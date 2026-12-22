import sys
from pathlib import Path

ENGINE_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ENGINE_ROOT))

from app.viseme_mapper import VisemeMapper, PHONEME_TO_VISEME, VISEME_SHAPES


def test_phoneme_to_viseme_covers_key_groups():
    assert PHONEME_TO_VISEME["SIL"] == "REST"
    assert PHONEME_TO_VISEME["PAU"] == "REST"
    assert PHONEME_TO_VISEME["M"] == "BMP"
    assert PHONEME_TO_VISEME["B"] == "BMP"
    assert PHONEME_TO_VISEME["P"] == "BMP"
    assert PHONEME_TO_VISEME["F"] == "FV"
    assert PHONEME_TO_VISEME["AA"] == "AA"
    assert PHONEME_TO_VISEME["IY"] == "EE"
    assert PHONEME_TO_VISEME["UW"] == "OO"


def test_viseme_shapes_have_valid_keys():
    for name, shape in VISEME_SHAPES.items():
        assert "open" in shape and "width" in shape and "round" in shape, f"Missing keys in {name}"
        assert 0.0 <= shape["open"] <= 1.0


def test_viseme_mapper_merges_short_segments_and_respects_silence():
    mapper = VisemeMapper(min_hold_sec=0.07)
    timeline = [
        {"phoneme": "SIL", "start": 0.0, "end": 0.2, "energy": 0.0},
        {"phoneme": "P", "start": 0.2, "end": 0.30, "energy": 0.6},
        {"phoneme": "AA", "start": 0.30, "end": 0.34, "energy": 0.85},  # short -> merged
        {"phoneme": "M", "start": 0.34, "end": 0.55, "energy": 0.5},
        {"phoneme": "SIL", "start": 0.55, "end": 0.8, "energy": 0.0},
    ]
    visemes = mapper.map_timeline(timeline)
    assert len(visemes) >= 3
    assert visemes[0]["viseme"] == "REST"
    assert visemes[-1]["viseme"] == "REST"
    for v in visemes:
        assert v["end"] >= v["start"]

    # Silent phoneme or near-zero energy must always collapse to REST
    silent = mapper.map_timeline([{"phoneme": "AA", "start": 0.0, "end": 0.2, "energy": 0.005}])
    assert silent[0]["viseme"] == "REST"

    sample = mapper.sample_at_time(visemes, 0.25)
    assert sample["viseme"] == "BMP"
    assert "open" in sample and "width" in sample
