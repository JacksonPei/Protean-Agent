"""The wake-word matcher is a pure function — so it gets deterministic evals.
Whisper mangles phrases in predictable ways; these cases pin the fuzziness."""

import pytest

from protean.gateway.voice import matches_wake

SHOULD_WAKE = [
    ("protean protean", "protean protean"),
    ("Protean, protean!", "protean protean"),            # punctuation
    ("proteanprotean", "protean protean"),               # whisper drops the space
    ("so anyway protean protean schedule it", "protean protean"),  # embedded in speech
    ("proteen protean", "protean protean"),           # one-letter mangle → fuzzy match
    ("Hey Protean", "hey protean"),
    ("hey computer, what's up", "hey computer"),
    ("protein protein", "protean protean,protein protein"),
    ("proteanprotean", "protean protean,proteanprotean"),
]

SHOULD_NOT_WAKE = [
    ("what a nice day", "protean protean"),
    ("wake up call at nine", "protean protean"),
    ("", "protean protean"),
    ("protean protean", ""),                        # no wake word configured
    ("walk to work", "protean protean"),
]


@pytest.mark.parametrize("heard,wake", SHOULD_WAKE, ids=[h for h, _ in SHOULD_WAKE])
def test_wakes(heard, wake):
    assert matches_wake(heard, wake)


@pytest.mark.parametrize("heard,wake", SHOULD_NOT_WAKE, ids=[h or "empty" for h, _ in SHOULD_NOT_WAKE])
def test_stays_asleep(heard, wake):
    assert not matches_wake(heard, wake)
