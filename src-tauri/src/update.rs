//! Updating the app in place from its GitHub release.
//!
//! The release publishes a `latest.json` naming each platform's package and its
//! minisign signature; `tauri-plugin-updater` refuses a package whose signature
//! does not match the public key in `tauri.conf.json`. All of it runs here
//! rather than in the webview, so no window holds a permission to install
//! anything, and every window sees one answer: the check is cached app-wide,
//! and each change of stage is sent to every window as `muster://update`.
//!
//! Nothing here restarts on its own. A restart ends every session in every
//! window, so it happens only on the user's click, after the same question a
//! quit asks when sessions are running.
//!
//! Installing comes first and is separate, so the download happens while the
//! user works. On macOS and Linux it replaces the app on disk while the old one
//! keeps running. Windows' installer has to replace the running executable and
//! exits the app, so there the package is only downloaded and held, and the
//! installer runs on the restart.

use std::sync::Mutex;
use std::time::{Duration, SystemTime};

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, Updater, UpdaterExt};

use crate::pty;

/// How often GitHub is asked. Every window asks on opening and hourly, and
/// within this span the last check answers, so the cadence is this one
/// however many windows are open.
const CHECK_EVERY: Duration = Duration::from_secs(6 * 60 * 60);

/// The longest a check or a download may go without a byte arriving, so a
/// stalled download gives the stage back rather than holding it at
/// `Installing`. A gap rather than a total: a slow link still finishes.
const STALL_AFTER: Duration = Duration::from_secs(60);

/// Where an announced update is.
#[derive(Clone, Copy, Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Stage {
    Available,
    Installing,
    /// Ready for the restart: on disk on macOS and Linux, where the next launch
    /// runs it anyway; held in memory on Windows, where the restart installs it.
    Installed,
}

/// An update as the webview sees it.
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateState {
    pub version: String,
    pub stage: Stage,
    /// The last try at it failed: the download or install, or on Windows the
    /// installer's start. Cleared when the next try starts, or when a check
    /// finds a different release.
    pub failed: bool,
}

/// What every command answers and every event carries. The revision grows
/// with each change, so a window can tell a reply that crossed an event in
/// flight from the newer of the two: replies and events travel separately.
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Snapshot {
    pub revision: u64,
    pub update: Option<UpdateState>,
}

#[derive(Default)]
struct Found {
    revision: u64,
    /// The wall clock's, so a Mac's sleep counts toward the next check.
    checked: Option<SystemTime>,
    update: Option<(Update, Stage)>,
    failed: bool,
    /// The downloaded package, on Windows only; see the module comment.
    package: Option<Vec<u8>>,
    /// A restart is under way, its question perhaps on screen: a second one,
    /// from another control, is refused rather than asked twice.
    restarting: bool,
    /// Counts the checks sent, so one answering after a later one is dropped.
    asked: u64,
    /// Windows' installer ended the sessions before it tried to start.
    ended: bool,
}

impl Found {
    fn snapshot(&self) -> Snapshot {
        Snapshot {
            revision: self.revision,
            update: self.update.as_ref().map(|(update, stage)| UpdateState {
                version: update.version.clone(),
                stage: *stage,
                failed: self.failed,
            }),
        }
    }
}

#[derive(Default)]
pub struct Updates(Mutex<Found>);

impl Updates {
    fn lock(&self) -> std::sync::MutexGuard<'_, Found> {
        self.0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Changes what was found and tells every window, from inside the lock so
    /// the windows hear the changes in the order they were made.
    fn change<T>(&self, app: &AppHandle, apply: impl FnOnce(&mut Found) -> T) -> T {
        let mut found = self.lock();
        found.revision += 1;
        let answer = apply(&mut found);
        let _ = app.emit("muster://update", found.snapshot());
        answer
    }
}

/// The restart question's words in the interface language. Each body is a
/// template whose `{{count}}` is the number of running sessions.
#[derive(Clone, Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestartWords {
    pub title: String,
    pub body_one: String,
    pub body_other: String,
    pub restart: String,
    pub cancel: String,
}

/// Asks GitHub for a newer release, unless one was asked within `CHECK_EVERY`.
/// `force` is the user asking, and always reaches the network.
///
/// Never in a development build: the updater replaces the directory the
/// executable runs from, which there is `target/debug`, not a bundle.
#[tauri::command]
pub async fn update_check(app: AppHandle, force: bool) -> Result<Snapshot, String> {
    if cfg!(debug_assertions) {
        return Err("updates are off in a development build".into());
    }
    let updates = app.state::<Updates>();
    let ticket = {
        let mut found = updates.lock();
        // One being installed is the one the user asked for, and one installed
        // runs from the restart, whose own check finds anything later: only a
        // check by hand still asks, and an offline window still sees it.
        let prepared = matches!(
            found.update,
            Some((_, Stage::Installing | Stage::Installed))
        );
        if !due(found.checked, SystemTime::now(), force) || (prepared && !force) {
            return Ok(found.snapshot());
        }
        found.asked += 1;
        found.asked
    };
    // From when it was asked, so a window's timer a span later finds it due.
    let asked = SystemTime::now();
    let latest = updater(&app)
        .map_err(|error| error.to_string())?
        .check()
        .await
        .map_err(|error| error.to_string())?;
    Ok(updates.change(&app, |found| {
        let stale = found.asked != ticket;
        let prepared = matches!(
            found.update,
            Some((_, Stage::Installing | Stage::Installed))
        );
        if !stale {
            found.checked = Some(asked);
        }
        if !stale && !prepared {
            let same = matches!(
                (&found.update, &latest),
                (Some((was, _)), Some(now)) if was.version == now.version
            );
            found.failed &= same;
            found.update = latest.map(|update| (update, Stage::Available));
        }
        found.snapshot()
    }))
}

/// The update as last found, without asking GitHub: for a window opened while
/// automatic checks are off.
///
/// Async, so it runs off the main thread: the lock it takes can be held by a
/// restart waiting on that thread.
#[tauri::command]
pub async fn update_current(app: AppHandle) -> Result<Snapshot, String> {
    Ok(app.state::<Updates>().lock().snapshot())
}

/// Downloads and installs the update, to run from the restart.
#[tauri::command]
pub async fn update_install(app: AppHandle) -> Result<(), String> {
    install(&app).await
}

/// Installs the update if it is not yet, then restarts into it — asking first
/// when sessions are running, since a restart ends every one of them.
/// Answers whether the restart is going ahead.
///
/// The question comes after the download, so the sessions it counts are the
/// ones the restart ends, not those open before a download of minutes.
#[tauri::command]
pub async fn update_restart(app: AppHandle, words: RestartWords) -> Result<bool, String> {
    let updates = app.state::<Updates>();
    if std::mem::replace(&mut updates.lock().restarting, true) {
        return Ok(false);
    }
    let answer = restart(&app, &words).await;
    updates.lock().restarting = false;
    answer
}

async fn restart(app: &AppHandle, words: &RestartWords) -> Result<bool, String> {
    install(app).await?;
    // Counted again once answered: a session started while the question was
    // on screen ends too, and the user has not been told about it.
    let mut told = 0;
    loop {
        let live = app.state::<pty::Sessions>().live();
        if live <= told {
            break;
        }
        if !ask(app, words, live) {
            return Ok(false);
        }
        told = live;
    }
    let updates = app.state::<Updates>();
    if updates.lock().failed {
        updates.change(app, |found| found.failed = false);
    }
    if let Err(error) = run_installer(app) {
        // Past `on_before_exit` the sessions are gone, so the app restarts as
        // it is rather than stay open over ended terminals; the tabs reopen,
        // and the update is offered again.
        if updates.lock().ended {
            app.request_restart();
            return Ok(true);
        }
        updates.change(app, |found| found.failed = true);
        return Err(error);
    }
    // Through `RunEvent::Exit`, so the sessions end and the window state is
    // saved exactly as on a quit.
    app.request_restart();
    Ok(true)
}

/// Whether a check has to reach the network.
/// A clock set back since counts as due rather than as never.
fn due(checked: Option<SystemTime>, now: SystemTime, force: bool) -> bool {
    force
        || checked.is_none_or(|at| {
            now.duration_since(at)
                .map_or(true, |since| since >= CHECK_EVERY)
        })
}

/// The restart question's body, filled in.
fn restart_body(words: &RestartWords, live: usize) -> String {
    let body = if live == 1 {
        &words.body_one
    } else {
        &words.body_other
    };
    body.replace("{{count}}", &live.to_string())
}

/// Asks before a restart ends running sessions. Blocking is safe here: a
/// command runs off the main thread, which is the one that draws the dialog.
fn ask(app: &AppHandle, words: &RestartWords, live: usize) -> bool {
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

    app.dialog()
        .message(restart_body(words, live))
        .title(&words.title)
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            words.restart.clone(),
            words.cancel.clone(),
        ))
        .blocking_show()
}

async fn install(app: &AppHandle) -> Result<(), String> {
    let updates = app.state::<Updates>();
    let update = updates.change(app, |found| match &mut found.update {
        None => Err("no update to install".to_string()),
        Some((_, Stage::Installed)) => Ok(None),
        Some((_, Stage::Installing)) => Err("already installing".into()),
        Some((update, stage)) => {
            *stage = Stage::Installing;
            found.failed = false;
            Ok(Some(update.clone()))
        }
    })?;
    let Some(update) = update else {
        return Ok(());
    };
    let mut result = prepare(&update).await;
    updates.change(app, |found| {
        if let Some((_, stage)) = &mut found.update {
            *stage = if result.is_ok() {
                Stage::Installed
            } else {
                Stage::Available
            };
        }
        found.failed = result.is_err();
        if let Ok(package) = result.as_mut() {
            found.package = package.take();
        }
    });
    result.map(drop).map_err(|error| error.to_string())
}

/// Installs in place, or on Windows downloads and answers the package to hold.
async fn prepare(update: &Update) -> tauri_plugin_updater::Result<Option<Vec<u8>>> {
    if cfg!(windows) {
        update.download(|_, _| {}, || {}).await.map(Some)
    } else {
        update
            .download_and_install(|_, _| {}, || {})
            .await
            .map(|()| None)
    }
}

/// Runs a held package's installer, which on Windows ends the app. Elsewhere
/// nothing is held, and the restart alone runs the new version.
fn run_installer(app: &AppHandle) -> Result<(), String> {
    // Copied out, and the lock let go: the installer's exit runs `shut_down`,
    // which waits on the main thread. Kept, too, for a retry after a failure
    // before the sessions ended.
    let updates = app.state::<Updates>();
    let held = {
        let found = updates.lock();
        match (&found.update, &found.package) {
            (Some((update, _)), Some(package)) => Some((update.clone(), package.clone())),
            _ => None,
        }
    };
    match held {
        Some((update, package)) => update.install(package).map_err(|error| error.to_string()),
        None => Ok(()),
    }
}

/// The updater, ending the sessions before Windows' installer exits the app —
/// it calls `std::process::exit`, which no `RunEvent` precedes.
fn updater(app: &AppHandle) -> tauri_plugin_updater::Result<Updater> {
    let handle = app.clone();
    app.updater_builder()
        .configure_client(|client| {
            client
                .connect_timeout(STALL_AFTER)
                .read_timeout(STALL_AFTER)
        })
        .on_before_exit(move || {
            handle.state::<Updates>().lock().ended = true;
            crate::shut_down(&handle);
        })
        .build()
}

#[cfg(test)]
#[path = "update_tests.rs"]
mod tests;
