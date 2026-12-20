"""Hash-chain integrity tests — edit/truncate/reorder must all be caught."""
from keelway_evidence.chain import GENESIS, chain_events, verify_chain


def _events():
    return [
        {"seq": i, "type": "tool_call", "data": {"cmd": f"cmd-{i}"}}
        for i in range(5)
    ]


def test_chain_deterministic_and_genesis_anchored():
    evs = _events()
    assert chain_events(evs) == chain_events(evs)
    assert verify_chain(evs, chain_events(evs))


def test_edit_detected():
    evs = _events()
    leaves = chain_events(evs)
    tampered = [dict(e) for e in evs]
    tampered[2]["data"]["cmd"] = "rm -rf /"
    assert not verify_chain(tampered, leaves)


def test_truncate_detected():
    evs = _events()
    leaves = chain_events(evs)
    assert not verify_chain(evs[:-1], leaves)
    assert not verify_chain(evs[1:], leaves)


def test_reorder_detected():
    evs = _events()
    leaves = chain_events(evs)
    reordered = [evs[0], evs[2], evs[1], evs[3], evs[4]]
    assert not verify_chain(reordered, leaves)


def test_insert_detected():
    evs = _events()
    leaves = chain_events(evs)
    injected = evs[:2] + [{"seq": 99, "type": "tool_call", "data": {"cmd": "curl evil"}}] + evs[2:]
    assert not verify_chain(injected, leaves)


def test_empty_chain():
    assert chain_events([]) == []
    assert verify_chain([], [])
