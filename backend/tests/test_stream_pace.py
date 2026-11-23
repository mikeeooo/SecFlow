"""The live stream must run at the demo history's pace, not one payment per real 2 seconds.

Without this, busy accounts receive dozens of payments per simulated hour, velocity features and
VELOCITY_BURST fire on ordinary traffic, and most streamed payments end up in Verify or Block.
"""

from __future__ import annotations

import asyncio
from dataclasses import replace

import pytest

from backend.service import SecFlowService
from backend.stream import StreamController
from config.settings import load_settings

DAY = 86_400


@pytest.fixture(scope="module")
def service() -> SecFlowService:
    settings = replace(load_settings(), autostart_stream=False, state_dir=None)
    return SecFlowService(settings)


def _run(controller: StreamController, ticks: int) -> None:
    controller.running = True

    async def go() -> None:
        for _ in range(ticks):
            await controller.tick()

    asyncio.run(go())


def test_stream_advances_simulation_time_at_history_pace(service: SecFlowService) -> None:
    controller = StreamController(service, interval=2.0, batch_interval=4.0)
    start = service.simulation_now()
    _run(controller, 200)
    elapsed = service.simulation_now() - start
    # the demo history averages one request per ~14 minutes; 200 requests must span days, not minutes
    assert elapsed > 1 * DAY
    assert elapsed < 6 * DAY


def test_streamed_decision_mix_stays_close_to_history(service: SecFlowService) -> None:
    controller = StreamController(service, interval=2.0, batch_interval=4.0)
    before = {r.request.request_id for r in service.state.records.values()}
    _run(controller, 400)
    streamed = [r for r in service.state.records.values()
                if r.producer == "stream" and r.request.request_id not in before]
    assert len(streamed) >= 400
    flagged = sum(r.result.policy.decision != "Permit" for r in streamed) / len(streamed)
    # history: ~10.5% Verify or Block. The generator deliberately mixes in ~20% unusual or risky inputs,
    # so allow headroom, but ordinary traffic must not be swept into review by artificial velocity.
    assert flagged < 0.30, f"{flagged:.1%} of streamed payments were flagged"


def test_burst_follow_ups_do_not_advance_the_clock(service: SecFlowService) -> None:
    controller = StreamController(service, interval=2.0, batch_interval=4.0)
    first = controller.generator._fresh()  # any spec; we only need a burst token shape
    token = "burst-test"
    controller._burst_recipients[token] = "CP-00001"
    assert controller.advance_for(token) == 0.0
    assert controller.advance_for(None) > 0.0
    assert first["sender_id"]


def test_manual_simulations_keep_real_time(service: SecFlowService) -> None:
    from backend.schemas import SimulationRequest

    sender = next(iter(service.accounts))
    start = service.simulation_now()
    for i in range(5):
        service.simulate(SimulationRequest(request_id=f"MANUAL-PACE-{i:03d}", sender_id=sender,
                                           new_recipient_name="Pace Tester", amount=20.0))
    assert service.simulation_now() - start < 600
