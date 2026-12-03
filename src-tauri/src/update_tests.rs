use super::*;

fn words() -> RestartWords {
    RestartWords {
        title: "Restart to update?".into(),
        body_one: "{{count}} session still running.".into(),
        body_other: "{{count}} sessions still running.".into(),
        restart: "Restart".into(),
        cancel: "Cancel".into(),
    }
}

#[test]
fn the_first_check_reaches_the_network() {
    assert!(due(None, SystemTime::now(), false));
}

#[test]
fn a_check_within_six_hours_is_answered_from_the_last_one() {
    assert_eq!(CHECK_EVERY, Duration::from_secs(6 * 60 * 60));
    let at = SystemTime::now();
    assert!(!due(
        Some(at),
        at + CHECK_EVERY - Duration::from_secs(60),
        false
    ));
    assert!(due(Some(at), at + CHECK_EVERY, false));
}

#[test]
fn a_clock_set_back_checks_rather_than_never_again() {
    let at = SystemTime::now();
    assert!(due(Some(at), at - Duration::from_secs(60), false));
}

#[test]
fn asking_by_hand_always_checks() {
    let at = SystemTime::now();
    assert!(due(Some(at), at, true));
}

#[test]
fn the_restart_question_counts_the_sessions_it_ends() {
    assert_eq!(restart_body(&words(), 1), "1 session still running.");
    assert_eq!(restart_body(&words(), 4), "4 sessions still running.");
}
