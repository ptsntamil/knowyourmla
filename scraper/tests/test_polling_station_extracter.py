"""Unit tests for polling station extraction helper and prompt formatting."""

import os
import sys
import json
from unittest.mock import MagicMock, patch
import pytest

sys.path.append(os.path.join(os.path.dirname(__file__), ".."))
from polling_station.polling_station_extracter import (
    _calculate_chunk_size,
    _build_constituency_constraints,
    _format_extraction_prompt,
    _determine_next_range,
    _save_extraction_results,
    deduplicate_and_check_stations,
    compute_total_votes,
    _load_resumed_state,
    is_data_valid,
    _has_completed_summary_and_postal,
    _ensure_summary_and_postal_recovery,
    _detect_counts_from_pdf,
    confirm_counts_with_user,
    _resolve_counts_from_meta,
    extract_polling_data,
    get_expected_candidate_count,
    is_station_candidate_count_valid,
    find_mismatched_candidate_stations,
    group_station_numbers_into_ranges,
    _format_rerun_prompt,
    _merge_new_candidates,
    _replace_or_append_station,
    _apply_rerun_chunk_results,
    _extract_rerun_range,
    _rerun_mismatched_ranges,
    _verify_and_rerun_mismatched_stations,
    extract_station_number,
    station_sort_key,
    resolve_model_name,
    _get_candidate_models,
    _parse_json_response,
    _is_retryable_model_error,
    _send_gemini_request,
    _try_extract_chunk,
    _handle_exhausted_key,
    _adjust_next_chunk_range,
    _should_stop_after_chunk,
    print_performance_summary,
    ensure_api_keys,
    get_pdf_path,
)


@pytest.mark.parametrize(
    "cand_count, candidates, expected_chunk",
    [
        (None, {"1": "A", "2": "B"}, 75),
        (None, {str(i): "A" for i in range(1, 22)}, 50),
        (None, {str(i): "A" for i in range(1, 35)}, 30),
        (16, {}, 75),
        (25, {}, 50),
        (35, {}, 30),
        (35, {"1": "A"}, 30),  # explicit cand_count takes precedence over len(cand)
    ],
)
def test_calculate_chunk_size(cand_count, candidates, expected_chunk):
    """Test chunk size calculation based on candidates count."""
    assert _calculate_chunk_size(cand_count, candidates) == expected_chunk


def test_build_constituency_constraints_both():
    """Test constraint text when both candidate count and station count are provided."""
    text = _build_constituency_constraints(candidates_count=16, station_count=248)
    assert "TOTAL CANDIDATES IN CONSTITUENCY: EXACTLY 16 candidates" in text
    assert "'1' through '16'" in text
    assert "TOTAL POLLING STATION ROWS IN CONSTITUENCY: EXACTLY 248 rows" in text
    assert "Sl. No. 1 to 248" in text


def test_build_constituency_constraints_none():
    """Test constraint text when neither candidate count nor station count are provided."""
    text = _build_constituency_constraints(candidates_count=None, station_count=None)
    assert "TOTAL CANDIDATES IN CONSTITUENCY: Not specified" in text
    assert "TOTAL POLLING STATIONS IN CONSTITUENCY: Not specified" in text


def test_format_extraction_prompt():
    """Test formatting prompt template with counts and constraints."""
    template = (
        "Range: {{START_PS}} to {{END_PS}}\n"
        "Total Stations: {{STATION_COUNT}}\n"
        "Total Candidates: {{CANDIDATES_COUNT}}\n"
        "Expected: {{END_PS - START_PS + 1}}\n"
        "JSON: {\"total_stations\": {{TOTAL_STATIONS_JSON}}, \"total_candidates\": {{CANDIDATES_COUNT_JSON}}}\n"
        "Constraints:\n{{CONSTITUENCY_CONSTRAINTS}}"
    )
    res = _format_extraction_prompt(
        template, start=1, end=75, candidates_count=18, station_count=210
    )
    assert "Range: 1 to 75" in res
    assert "Total Stations: 210" in res
    assert "Total Candidates: 18" in res
    assert "Expected: 75" in res
    assert '"total_stations": 210' in res
    assert '"total_candidates": 18' in res
    assert "TOTAL CANDIDATES IN CONSTITUENCY: EXACTLY 18 candidates" in res
    assert "TOTAL POLLING STATION ROWS IN CONSTITUENCY: EXACTLY 210 rows" in res


def test_format_extraction_prompt_none_values():
    """Test formatting prompt template when counts are None."""
    template = (
        "Range: {{START_PS}} to {{END_PS}}\n"
        "JSON: {\"total_stations\": {{TOTAL_STATIONS_JSON}}, \"total_candidates\": {{CANDIDATES_COUNT_JSON}}}"
    )
    res = _format_extraction_prompt(
        template, start=1, end=50, candidates_count=None, station_count=None
    )
    assert "Range: 1 to 50" in res
    assert '"total_stations": null' in res
    assert '"total_candidates": null' in res


def test_determine_next_range_with_station_count_capped():
    """Test that next range stops or caps at station_count."""
    # Already reached station count
    next_s, next_e, ce = _determine_next_range(
        data={"stations": [{"ps": 200}]},
        start_ps=151,
        end_ps=200,
        candidates={},
        new_found=50,
        consecutive_empty=0,
        station_count=200,
    )
    assert next_s is None
    assert next_e is None

    # Next chunk exceeds station count -> capped at station_count
    next_s, next_e, ce = _determine_next_range(
        data={"stations": [{"ps": 100}]},
        start_ps=51,
        end_ps=100,
        candidates={},
        new_found=50,
        consecutive_empty=0,
        station_count=130,
        candidates_count=10,
    )
    assert next_s == 101
    assert next_e == 130  # capped at 130 instead of 101 + 75 - 1


def test_determine_next_range_from_next_range_field():
    """Test parsing next_range dictionary returned by Gemini."""
    next_s, next_e, ce = _determine_next_range(
        data={"next_range": {"start": 76, "end": 150}},
        start_ps=1,
        end_ps=75,
        candidates={},
        new_found=75,
        consecutive_empty=0,
        station_count=120,
    )
    assert next_s == 76
    assert next_e == 120  # capped at station_count


def test_save_extraction_results(tmp_path):
    """Test saving extraction results with validation metadata."""
    out_file = str(tmp_path / "128.json")
    meta = {"ac_no": 128, "ac_name": "Oddanchatram"}
    cand = {"1": {"name": "Candidate A"}}
    stations = [{"ps": 1, "v": {"1": 100}}]
    state = {"postal_data": {"v": {"1": 10}}, "summary_data": {"valid": 110}}

    res = _save_extraction_results(
        out_file, meta, cand, stations, state, candidates_count=1, station_count=1
    )
    assert res["meta"]["total_stations"] == 1
    assert res["meta"]["total_candidates"] == 1
    assert res["validation"]["actual_station_count"] == 1
    assert res["validation"]["expected_station_count"] == 1
    assert res["validation"]["station_count_matches"] is True
    assert res["validation"]["expected_candidate_count"] == 1
    assert res["validation"]["candidate_count_matches"] is True

    assert os.path.exists(out_file)
    with open(out_file, "r") as f:
        saved = json.load(f)
    assert saved["meta"]["ac_no"] == 128


def test_load_resumed_state_with_station_count(tmp_path):
    """Test loading resumed state when station_count is specified."""
    out_file = str(tmp_path / "050.json")
    with open(out_file, "w") as f:
        json.dump({"stations": [{"ps": 1}, {"ps": 50}], "candidates": {"1": "A"}}, f)

    all_st, cand, meta, state, start, end = _load_resumed_state(
        out_file, ac_id=50, candidates_count=10, station_count=80
    )
    assert len(all_st) == 2
    assert start == 51
    assert end == 80  # 51 + 75 - 1 = 125, capped at 80


def test_is_data_valid_and_has_completed_summary():
    """Test data validation helper methods."""
    assert is_data_valid(None) is False
    assert is_data_valid({}) is False
    assert is_data_valid({"v": {}}) is False
    assert is_data_valid({"v": {"1": 100}}) is True
    assert is_data_valid({"v": {}, "valid": 200}) is True

    valid_state = {
        "postal_data": {"v": {"1": 10}, "valid": 10},
        "summary_data": {"v": {"1": 100}, "valid": 100},
        "total_votes_data": {"v": {"1": 110}, "valid": 110},
    }
    assert _has_completed_summary_and_postal(valid_state) is True

    incomplete_state = {"postal_data": None, "summary_data": {"valid": 100}}
    assert _has_completed_summary_and_postal(incomplete_state) is False


def test_download_pdf_skips_existing(tmp_path, monkeypatch):
    """Test that download_pdf skips downloading if file already exists with size > 0."""
    from polling_station import polling_station_extracter

    ac_dir = tmp_path / "AC128"
    ac_dir.mkdir()
    existing_file = ac_dir / "AC128.pdf"
    existing_file.write_bytes(b"existing pdf content")

    monkeypatch.setattr(polling_station_extracter, "ASSETS_DIR", str(tmp_path))

    mock_requests_get = MagicMock()
    monkeypatch.setattr("requests.get", mock_requests_get)

    # 1. Default (force=False) -> should skip download and NOT call requests.get
    path = polling_station_extracter.download_pdf("http://fake.url/AC128.pdf", 128, force=False)
    assert path == str(existing_file)
    mock_requests_get.assert_not_called()

    # 2. force=True -> should call requests.get and overwrite
    mock_response = MagicMock()
    mock_response.iter_content.return_value = [b"new content"]
    mock_requests_get.return_value = mock_response

    path2 = polling_station_extracter.download_pdf("http://fake.url/AC128.pdf", 128, force=True)
    assert path2 == str(existing_file)
    mock_requests_get.assert_called_once()
    assert existing_file.read_bytes() == b"new content"


def test_get_pdf_path_skips_web_link_when_file_exists(tmp_path, monkeypatch):
    """Test that get_pdf_path avoids calling get_pdf_link when file exists locally."""
    from polling_station import polling_station_extracter

    pdf_dir = tmp_path / "pdf"
    pdf_dir.mkdir()
    existing_file = pdf_dir / "AC005.pdf"
    existing_file.write_bytes(b"pdf data")

    monkeypatch.setattr(polling_station_extracter, "PDF_DIR", str(pdf_dir))

    mock_get_pdf_link = MagicMock()
    monkeypatch.setattr(polling_station_extracter, "get_pdf_link", mock_get_pdf_link)

    path = polling_station_extracter.get_pdf_path(5, force=False)
    assert path == str(existing_file)
    mock_get_pdf_link.assert_not_called()


def test_get_expected_candidate_count():
    """Test determining expected candidate count from arguments or dictionary."""
    assert get_expected_candidate_count(25, {"1": "A"}) == 25
    assert get_expected_candidate_count(None, {"1": "A", "2": "B"}) == 2
    assert get_expected_candidate_count(0, {"1": "A"}) == 1
    assert get_expected_candidate_count(None, {}) == 0


def test_is_station_candidate_count_valid():
    """Test candidate count validation for individual polling stations."""
    # Expected <= 0 or not dict -> returns True or False safely
    assert is_station_candidate_count_valid({"ps": 1}, expected_candidates=0) is True
    assert is_station_candidate_count_valid("invalid", expected_candidates=5) is False

    # Missing or invalid v
    assert is_station_candidate_count_valid({"ps": 1}, expected_candidates=2) is False
    assert is_station_candidate_count_valid({"ps": 1, "v": None}, expected_candidates=2) is False

    # Count mismatches
    assert is_station_candidate_count_valid({"ps": 1, "v": {"1": 10}}, expected_candidates=2) is False
    assert (
        is_station_candidate_count_valid(
            {"ps": 1, "v": {"1": 10, "2": 20, "3": 0}}, expected_candidates=2
        )
        is False
    )

    # Valid count
    assert (
        is_station_candidate_count_valid(
            {"ps": 1, "v": {"1": 10, "2": 20}}, expected_candidates=2
        )
        is True
    )

    # Key validation
    cand_dict = {"1": "Alice", "2": "Bob"}
    # Correct keys
    assert (
        is_station_candidate_count_valid(
            {"ps": 1, "v": {"1": 10, "2": 20}},
            expected_candidates=2,
            candidates=cand_dict,
        )
        is True
    )
    # Incorrect keys (has '3' instead of '2')
    assert (
        is_station_candidate_count_valid(
            {"ps": 1, "v": {"1": 10, "3": 20}},
            expected_candidates=2,
            candidates=cand_dict,
        )
        is False
    )


def test_find_mismatched_candidate_stations():
    """Test finding all station numbers with mismatched candidate counts."""
    stations = [
        {"ps": 1, "v": {"1": 10, "2": 20}},
        {"ps": 2, "v": {"1": 15}},  # 1 vote instead of 2
        {"ps": 3, "v": {"1": 5, "2": 0}},
        {"ps": 4, "v": None},  # missing v
        {"ps": "invalid", "v": {"1": 10}},  # non-numeric ps
        {"non_station": True},  # missing ps
    ]
    cand = {"1": "A", "2": "B"}
    assert find_mismatched_candidate_stations(stations, expected_candidates=0) == []
    mismatched = find_mismatched_candidate_stations(stations, expected_candidates=2, candidates=cand)
    assert mismatched == [2, 4]


def test_group_station_numbers_into_ranges():
    """Test grouping station numbers into continuous (start, end) ranges."""
    assert group_station_numbers_into_ranges([]) == []
    assert group_station_numbers_into_ranges([214]) == [(214, 214)]
    assert group_station_numbers_into_ranges([1, 2, 3]) == [(1, 3)]
    assert group_station_numbers_into_ranges([1, 2, 5, 8, 9]) == [(1, 2), (5, 5), (8, 9)]

    # Test chunk size cap
    ranges = group_station_numbers_into_ranges([1, 2, 3, 4], max_chunk_size=2)
    assert ranges == [(1, 2), (3, 4)]


def test_format_rerun_prompt():
    """Test formatting targeted rerun prompt with candidate mapping."""
    template = "Extract range {{START_PS}} to {{END_PS}}."
    cand = {"1": "First Candidate", "2": "Second Candidate"}
    prompt = _format_rerun_prompt(
        prompt_template=template,
        start=214,
        end=214,
        candidates_count=2,
        station_count=234,
        candidates=cand,
    )
    assert "Extract range 214 to 214" in prompt
    assert "## CRITICAL RERUN INSTRUCTION" in prompt
    assert "Rows with 'Sl. No.' (sl_no) from 214 to 214" in prompt
    assert "Candidate ID mapping:" in prompt
    assert "1: First Candidate" in prompt
    assert "2: Second Candidate" in prompt


def test_merge_new_candidates():
    """Test merging newly discovered candidates without overwriting existing entries."""
    candidates = {"1": "Existing Alice"}
    _merge_new_candidates(candidates, {"1": "New Alice", "2": "Bob", "3": ""})
    assert candidates["1"] == "Existing Alice"
    assert candidates["2"] == "Bob"
    assert "3" not in candidates


def test_replace_or_append_station():
    """Test replacing an existing station or appending if not present."""
    stations = [{"ps": 1, "v": {"1": 10}}, {"ps": 2, "v": {"1": 20}}]

    # Replace existing ps 1
    _replace_or_append_station(stations, {"ps": 1, "v": {"1": 15, "2": 5}})
    assert len(stations) == 2
    assert stations[0]["v"] == {"1": 15, "2": 5}

    # Append new ps 3
    _replace_or_append_station(stations, {"ps": 3, "v": {"1": 30, "2": 10}})
    assert len(stations) == 3
    assert stations[2]["ps"] == 3


def test_apply_rerun_chunk_results():
    """Test applying rerun extraction results to master station list."""
    all_stations = [{"ps": 10, "v": {"1": 5}}]  # only 1 candidate, expected 2
    candidates = {"1": "Alice"}

    # Invalid / empty data returns 0
    assert _apply_rerun_chunk_results(None, all_stations, candidates, 2) == 0
    assert _apply_rerun_chunk_results({}, all_stations, candidates, 2) == 0

    # Data with valid station for ps 10 and invalid for ps 11
    data = {
        "candidates": {"2": "Bob"},
        "stations": [
            {"ps": 10, "v": {"1": 100, "2": 50}},  # valid 2 candidates
            {"ps": 11, "v": {"1": 20}},  # invalid (only 1 candidate)
        ],
    }
    corrected = _apply_rerun_chunk_results(data, all_stations, candidates, 2)
    assert corrected == 1
    assert candidates["2"] == "Bob"
    assert all_stations[0]["v"] == {"1": 100, "2": 50}
    assert len(all_stations) == 1  # invalid ps 11 was not added


def test_extract_rerun_range():
    """Test _extract_rerun_range with mocked Gemini chunk extraction."""
    mock_chat = MagicMock()
    mock_file = MagicMock()

    with patch("polling_station.polling_station_extracter._try_extract_chunk") as mock_try:
        # Success case
        mock_try.return_value = ({"stations": []}, False)
        data, chat, file_up, ki = _extract_rerun_range(
            mock_chat, mock_file, ["key1"], 0, "dummy.pdf", "prompt"
        )
        assert data == {"stations": []}
        assert ki == 0

        # Key exhausted case: key 0 exhausted, key 1 succeeds
        mock_try.side_effect = [(None, True), ({"stations": [{"ps": 5}]}, False)]
        with patch("polling_station.polling_station_extracter._init_gemini_chat") as mock_init:
            mock_new_client = MagicMock()
            mock_new_chat = MagicMock()
            mock_new_file = MagicMock()
            mock_init.return_value = (mock_new_client, mock_new_file, mock_new_chat)

            data, chat, file_up, ki = _extract_rerun_range(
                mock_chat, mock_file, ["key1", "key2"], 0, "dummy.pdf", "prompt"
            )
            assert data == {"stations": [{"ps": 5}]}
            assert ki == 1


def test_rerun_mismatched_ranges():
    """Test rerunning multiple mismatched station ranges."""
    stations = [{"ps": 5, "v": {"1": 10}}, {"ps": 8, "v": {"1": 20}}]
    candidates = {"1": "A", "2": "B"}

    with patch("polling_station.polling_station_extracter._extract_rerun_range") as mock_extract:
        mock_extract.side_effect = [
            ({"stations": [{"ps": 5, "v": {"1": 10, "2": 5}}]}, MagicMock(), MagicMock(), 0),
            ({"stations": [{"ps": 8, "v": {"1": 20, "2": 15}}]}, MagicMock(), MagicMock(), 0),
        ]
        chat, file_up, ki = _rerun_mismatched_ranges(
            mismatched_ps=[5, 8],
            chat=MagicMock(),
            file_upload=MagicMock(),
            keys=["k1"],
            key_index=0,
            pdf_path="test.pdf",
            prompt_template="template",
            all_stations=stations,
            candidates=candidates,
            expected_candidates=2,
            station_count=10,
        )
        assert stations[0]["v"] == {"1": 10, "2": 5}
        assert stations[1]["v"] == {"1": 20, "2": 15}


def test_verify_and_rerun_mismatched_stations():
    """Test overall verification and rerun workflow."""
    # 1. When candidates count is 0 / unknown, returns immediately without rerunning
    stations = [{"ps": 1, "v": {}}]
    chat, file_up, ki = _verify_and_rerun_mismatched_stations(
        chat=None,
        file_upload=None,
        keys=["k1"],
        key_index=0,
        pdf_path="test.pdf",
        prompt_template="template",
        all_stations=stations,
        candidates={},
        candidates_count=None,
        station_count=1,
    )
    assert ki == 0

    # 2. When all stations are already valid, skips rerun
    valid_stations = [
        {"ps": 2, "v": {"1": 10, "2": 20}},
        {"ps": 1, "v": {"1": 5, "2": 15}},
    ]
    with patch("polling_station.polling_station_extracter._rerun_mismatched_ranges") as mock_rerun:
        chat, file_up, ki = _verify_and_rerun_mismatched_stations(
            chat=None,
            file_upload=None,
            keys=["k1"],
            key_index=0,
            pdf_path="test.pdf",
            prompt_template="template",
            all_stations=valid_stations,
            candidates={"1": "A", "2": "B"},
            candidates_count=2,
            station_count=2,
        )
        mock_rerun.assert_not_called()
        # Stations should be sorted by ps
        assert valid_stations[0]["ps"] == 1
        assert valid_stations[1]["ps"] == 2

    # 3. When a station is mismatched, triggers rerun and corrects it
    faulty_stations = [
        {"ps": 1, "v": {"1": 10, "2": 20}},
        {"ps": 2, "v": {"1": 5}},  # missing candidate 2
    ]
    with patch("polling_station.polling_station_extracter._rerun_mismatched_ranges") as mock_rerun:
        def side_effect(mismatched, c, f, k, ki, p, t, all_st, cand, exp, st_cnt, **kwargs):
            # simulate correcting station 2
            all_st[1] = {"ps": 2, "v": {"1": 5, "2": 25}}
            return c, f, ki

        mock_rerun.side_effect = side_effect
        chat, file_up, ki = _verify_and_rerun_mismatched_stations(
            chat=None,
            file_upload=None,
            keys=["k1"],
            key_index=0,
            pdf_path="test.pdf",
            prompt_template="template",
            all_stations=faulty_stations,
            candidates={"1": "A", "2": "B"},
            candidates_count=2,
            station_count=2,
        )
        mock_rerun.assert_called_once()
        assert faulty_stations[1]["v"] == {"1": 5, "2": 25}


def test_save_extraction_results_with_candidate_verification(tmp_path):
    """Test that _save_extraction_results records candidate verification status."""
    out_file = str(tmp_path / "099.json")
    meta = {"ac_no": 99}
    cand = {"1": "A", "2": "B"}
    # One station valid, one station invalid
    stations = [
        {"ps": 1, "v": {"1": 10, "2": 20}},
        {"ps": 2, "v": {"1": 15}},  # 1 candidate instead of 2
    ]
    state = {"postal_data": None, "summary_data": None}

    res = _save_extraction_results(
        out_file, meta, cand, stations, state, candidates_count=2, station_count=2
    )
    val = res["validation"]
    assert val["mismatched_candidate_stations_count"] == 1
    assert val["candidate_count_per_station_matches"] is False
    assert val["mismatched_stations"] == [2]


def test_extract_station_number():
    """Test extracting integer station numbers from strings and ints."""
    assert extract_station_number(7) == 7
    assert extract_station_number("7") == 7
    assert extract_station_number("7 M") == 7
    assert extract_station_number("7 AW") == 7
    assert extract_station_number("104A") == 104
    assert extract_station_number("104 (W)") == 104
    assert extract_station_number(None) is None
    assert extract_station_number("TOTAL") is None


def test_station_sort_key():
    """Test natural sorting of polling stations with mixed formats."""
    stations = [
        {"ps": "10"},
        {"ps": "7 M"},
        {"ps": "1"},
        {"ps": "7 AW"},
        {"ps": 2},
        {"ps": "104A"},
        {"ps": "8"},
    ]
    stations.sort(key=station_sort_key)
    sorted_ps = [s["ps"] for s in stations]
    assert sorted_ps == ["1", 2, "7 AW", "7 M", "8", "10", "104A"]


def test_load_resumed_state_with_alphanumeric_ps(tmp_path):
    """Test that _load_resumed_state correctly handles alphanumeric station names like '7 M'."""
    out_file = str(tmp_path / "001.json")
    with open(out_file, "w") as f:
        json.dump(
            {
                "stations": [
                    {"ps": "7 M"},
                    {"ps": "7 AW"},
                    {"ps": "9 M"},
                    {"ps": "9 AW"},
                    {"ps": "61"},
                ],
                "candidates": {"1": "A"},
            },
            f,
        )

    all_st, cand, meta, state, start, end = _load_resumed_state(
        out_file, ac_id=1, candidates_count=10, station_count=405
    )
    assert len(all_st) == 5
    # Max numeric ps was 61, so resume start must be 62
    assert start == 62
    assert end == 62 + 75 - 1


def test_find_mismatched_candidate_stations_with_alphanumeric_ps():
    """Test finding mismatched candidate stations when ps contains strings."""
    stations = [
        {"ps": "7 M", "v": {"1": 10, "2": 20}},
        {"ps": "7 AW", "v": {"1": 15}},  # 1 vote instead of 2
        {"ps": "9 M", "v": {"1": 5, "2": 0}},
    ]
    cand = {"1": "A", "2": "B"}
    mismatched = find_mismatched_candidate_stations(stations, expected_candidates=2, candidates=cand)
    assert mismatched == [7]


def test_replace_or_append_station_alphanumeric():
    """Test replacing and appending stations with alphanumeric ps strings."""
    stations = [{"ps": "7 M", "valid": 100}]
    # Replace existing
    _replace_or_append_station(stations, {"ps": "7 M", "valid": 200})
    assert len(stations) == 1
    assert stations[0]["valid"] == 200

    # Append new
    _replace_or_append_station(stations, {"ps": "7 AW", "valid": 300})
    assert len(stations) == 2
    assert stations[1]["ps"] == "7 AW"


def test_resolve_model_name():
    """Test resolving CLI model arguments and shortcuts."""
    assert resolve_model_name("latest") == "gemini-3.8-flash"
    assert resolve_model_name("flash") == "gemini-3.8-flash"
    assert resolve_model_name("3.8") == "gemini-3.8-flash"
    assert resolve_model_name("lite") == "gemini-3.1-flash-lite"
    assert resolve_model_name("3.1-lite") == "gemini-3.1-flash-lite"
    assert resolve_model_name("2.5") == "gemini-2.5-flash"
    assert resolve_model_name("pro") == "gemini-2.5-pro"
    assert resolve_model_name("custom-model-x") == "custom-model-x"

    # Flag shortcuts take precedence
    assert resolve_model_name(is_lite=True) == "gemini-3.1-flash-lite"
    assert resolve_model_name(is_latest=True) == "gemini-3.8-flash"
    assert resolve_model_name(None) == "gemini-3.1-flash-lite"


def test_get_candidate_models():
    """Test prioritizing chat model and appending fallback models without duplicates."""
    mock_chat = MagicMock()
    mock_chat._model = "gemini-3.8-flash"
    candidates = _get_candidate_models(mock_chat)
    assert candidates[0] == "gemini-3.8-flash"
    assert "gemini-3.1-flash-lite" in candidates
    assert "gemini-3.5-flash-lite" in candidates
    assert len(candidates) == len(set(candidates))


def test_is_retryable_model_error():
    """Test identifying retryable model errors."""
    assert _is_retryable_model_error("503 Service Unavailable") is True
    assert _is_retryable_model_error("504 Gateway Timeout") is True
    assert _is_retryable_model_error("Model UNAVAILABLE at this time") is True
    assert _is_retryable_model_error("404 Model NOT_FOUND") is True
    assert _is_retryable_model_error("400 Bad Request: Invalid JSON") is False


def test_try_extract_chunk_fallback():
    """Test fallback to secondary model when primary model fails with retryable error."""
    mock_chat = MagicMock()
    mock_chat._model = "gemini-3.8-flash"
    mock_file = MagicMock()

    # First call with 3.8-flash raises 503, second call with 3.1-flash-lite succeeds
    mock_response = MagicMock()
    mock_response.text = '{"stations": [{"ps": 1, "v": {"1": 100}}]}'

    with patch("polling_station.polling_station_extracter._send_gemini_request") as mock_send:
        mock_send.side_effect = [
            Exception("503 UNAVAILABLE: Model is overloaded"),
            mock_response,
        ]
        timings = {}
        data, is_exhausted = _try_extract_chunk(
            mock_chat, mock_file, "prompt", ["k1"], 0, timings=timings
        )
        assert data is not None
        assert is_exhausted is False
        assert mock_send.call_count == 2
        assert timings.get("model_name") == "gemini-3.1-flash-lite"


def test_handle_exhausted_key(tmp_path):
    """Test rotating to the next key when current key is exhausted."""
    with patch("polling_station.polling_station_extracter._init_gemini_chat") as mock_init:
        mock_init.return_value = (MagicMock(), MagicMock(), MagicMock())
        next_ki, client, file_up, chat = _handle_exhausted_key(
            keys=["k1", "k2"], key_idx=0, pdf_path="test.pdf"
        )
        assert next_ki == 1
        assert client is not None
        mock_init.assert_called_once_with(["k1", "k2"], 1, "test.pdf", model="gemini-3.1-flash-lite")

        # When all keys exhausted
        next_ki2, c2, f2, ch2 = _handle_exhausted_key(
            keys=["k1", "k2"], key_idx=1, pdf_path="test.pdf"
        )
        assert next_ki2 == 2
        assert c2 is None


def test_adjust_next_chunk_range():
    """Test adjusting next chunk range according to chunk_size and station_count."""
    # Normal case without override
    assert _adjust_next_chunk_range(1, 75, None, None) == (1, 75)
    # With chunk size override
    assert _adjust_next_chunk_range(1, 75, 30, 200) == (1, 30)
    # Capped at station count
    assert _adjust_next_chunk_range(90, 150, 50, 100) == (90, 100)


def test_should_stop_after_chunk():
    """Test termination detection logic."""
    # When next start exists, do not stop
    assert _should_stop_after_chunk(51, {}, False) == (False, False)

    # When no next start, but summary and postal are complete -> stop
    valid_state = {
        "postal_data": {"v": {"1": 10}},
        "summary_data": {"v": {"1": 100}},
        "total_votes_data": {"v": {"1": 110}},
    }
    assert _should_stop_after_chunk(None, valid_state, False) == (True, False)

    # Incomplete state, first attempt -> request summary
    empty_state = {"postal_data": None, "summary_data": None}
    assert _should_stop_after_chunk(None, empty_state, False) == (False, True)

    # Incomplete state, already tried -> stop
    assert _should_stop_after_chunk(None, empty_state, True) == (True, True)


def test_print_performance_summary(capsys):
    """Test performance summary table rendering."""
    metrics = {
        "start_time": 100.0,
        "chunk_count": 4,
        "api_time": 12.5,
        "parse_time": 0.5,
        "save_time": 0.2,
    }
    with patch("time.time", return_value=120.0):
        print_performance_summary(metrics)
    out = capsys.readouterr().out
    assert "EXTRACTION PERFORMANCE BREAKDOWN" in out
    assert "Gemini API (LLM inference)" in out
    assert "JSON Parse & Repair" in out
    assert "Total Pipeline Runtime" in out


def test_get_pdf_path_explicit(tmp_path):
    """Test that explicit pdf_path takes precedence if it exists."""
    explicit_file = tmp_path / "custom.pdf"
    explicit_file.write_bytes(b"dummy")
    res = get_pdf_path(128, force=False, pdf_path=str(explicit_file))
    assert res == str(explicit_file)


def test_load_resumed_state_uses_sl_no_over_ps_no(tmp_path):
    """Test that _load_resumed_state uses sl_no when split stations cause ps_no < sl_no."""
    out_file = str(tmp_path / "003.json")
    with open(out_file, "w") as f:
        json.dump(
            {
                "stations": [
                    {"sl_no": 1, "ps_no": "1"},
                    {"sl_no": 2, "ps_no": "1A"},
                    {"sl_no": 399, "ps_no": "329"},
                ],
                "candidates": {"1": "A"},
            },
            f,
        )

    all_st, _, _, _, start, end = _load_resumed_state(
        out_file, ac_id=3, candidates_count=14, station_count=399
    )
    assert len(all_st) == 3
    # Max sl_no is 399, so start must be 400 (not 330 from max ps_no)
    assert start == 400
    assert end == 399


def test_station_sort_key_prioritizes_sl_no():
    """Test that station_sort_key preserves sl_no ordering when sl_no is present."""
    stations = [
        {"sl_no": 3, "ps_no": "2A(W)"},
        {"sl_no": 1, "ps_no": "1"},
        {"sl_no": 2, "ps_no": "2M"},
    ]
    stations.sort(key=station_sort_key)
    assert [s["sl_no"] for s in stations] == [1, 2, 3]


def test_find_mismatched_candidate_stations_uses_sl_no():
    """Test that find_mismatched_candidate_stations returns sl_no when available."""
    stations = [
        {"sl_no": 1, "ps_no": "1", "v": {"1": 10, "2": 20}},
        {"sl_no": 399, "ps_no": "329", "v": {"1": 15}},  # missing candidate 2
    ]
    assert find_mismatched_candidate_stations(stations, 2) == [399]


def test_ensure_summary_and_postal_recovery_lazy_init():
    """Test that missing postal/summary triggers lazy session init when chat is None."""
    state = {"postal_data": None, "summary_data": None}
    mock_chat = MagicMock()
    mock_file = MagicMock()

    with patch("polling_station.polling_station_extracter._init_gemini_chat") as mock_init, \
         patch("polling_station.polling_station_extracter._perform_dedicated_recovery") as mock_rec:
        mock_init.return_value = (MagicMock(), mock_file, mock_chat)
        chat, file_up, ki = _ensure_summary_and_postal_recovery(
            chat=None,
            file_upload=None,
            state=state,
            candidates={"1": "A"},
            candidates_count=1,
            keys=["k1"],
            key_index=0,
            pdf_path="AC003.pdf",
        )
        mock_init.assert_called_once()
        mock_rec.assert_called_once()
        assert chat is mock_chat
        assert file_up is mock_file
        assert ki == 0


def test_ensure_summary_and_postal_recovery_skips_when_complete():
    """Test that recovery is skipped when postal, summary, and total_votes are all valid."""
    state = {
        "postal_data": {"v": {"1": 10}, "total": 10},
        "summary_data": {"v": {"1": 100}, "total": 100},
        "total_votes_data": {"v": {"1": 110}, "total": 110},
    }
    with patch("polling_station.polling_station_extracter._init_gemini_chat") as mock_init, \
         patch("polling_station.polling_station_extracter._perform_dedicated_recovery") as mock_rec:
        _ensure_summary_and_postal_recovery(
            chat=None,
            file_upload=None,
            state=state,
            candidates={"1": "A"},
            keys=["k1"],
            pdf_path="AC003.pdf",
        )
        mock_init.assert_not_called()
        mock_rec.assert_not_called()


def test_save_extraction_results_includes_postal_and_summary_flags(tmp_path):
    """Test that validation records postal_present, summary_present, and total_votes_present flags."""
    out_file = str(tmp_path / "out.json")
    res = _save_extraction_results(
        out_file,
        meta={},
        cand={"1": "A"},
        all_st=[{"sl_no": 1, "ps_no": "1", "v": {"1": 50}}],
        state={
            "postal_data": None,
            "summary_data": {"v": {"1": 50}, "total": 50},
            "total_votes_data": {"v": {"1": 50}, "total": 50},
        },
        candidates_count=1,
        station_count=1,
    )
    assert res["validation"]["postal_present"] is False
    assert res["validation"]["summary_present"] is True
    assert res["validation"]["total_votes_present"] is True
    assert res["total_votes"]["total"] == 50


def test_compute_total_votes_combines_summary_and_postal():
    """Test that compute_total_votes adds polling_station_summary and postal."""
    summary = {"v": {"1": 100, "2": 50}, "valid": 150, "nota": 5, "rej": 0, "total": 155, "tendered": 1}
    postal = {"v": {"1": 10, "2": 5}, "valid": 15, "nota": 2, "rejected": 3, "total": 20}
    total = compute_total_votes(summary, postal)
    assert total == {
        "v": {"1": 110, "2": 55},
        "valid": 165,
        "nota": 7,
        "rejected": 3,
        "total": 175,
        "tendered": 1,
    }


def test_importer_resolve_ac_totals_uses_total_votes():
    """Test that PollingDataImporter._resolve_ac_totals prefers total_votes key."""
    from polling_station.import_polling_data import PollingDataImporter

    importer = object.__new__(PollingDataImporter)
    data = {
        "total_votes": {
            "v": {"1": 110, "2": 55},
            "valid": 165,
            "nota": 7,
            "rejected": 3,
            "total": 175,
        },
        "polling_station_summary": {"v": {"1": 100, "2": 50}, "valid": 150, "nota": 5, "rej": 0, "total": 155},
        "postal": {"v": {"1": 10, "2": 5}, "valid": 15, "nota": 2, "rejected": 3, "total": 20},
    }
    cand_totals, valid, nota, rej, polled = importer._resolve_ac_totals(data, stations=[])
    assert cand_totals == {"1": 110, "2": 55}
    assert valid == 165
    assert nota == 7
    assert rej == 3
    assert polled == 175


def test_detect_counts_from_pdf():
    """Test extracting only candidates_count and station_count from PDF."""
    mock_chat = MagicMock()
    mock_file = MagicMock()
    with patch("polling_station.polling_station_extracter._init_gemini_chat") as mock_init, \
         patch("polling_station.polling_station_extracter._try_extract_chunk") as mock_chunk:
        mock_init.return_value = (MagicMock(), mock_file, mock_chat)
        mock_chunk.return_value = ({"candidates_count": 14, "station_count": 399}, False)

        c_count, s_count, chat, file_up, ki = _detect_counts_from_pdf(
            chat=None,
            file_upload=None,
            keys=["k1"],
            key_index=0,
            pdf_path="AC003.pdf",
        )
        assert c_count == 14
        assert s_count == 399
        assert chat is mock_chat
        assert file_up is mock_file
        assert ki == 0


def test_confirm_counts_with_user_accept():
    """Test user confirming detected counts with 'y'."""
    with patch("builtins.input", return_value="y"):
        c, s = confirm_counts_with_user(14, 399)
        assert (c, s) == (14, 399)


def test_confirm_counts_with_user_override():
    """Test user rejecting detected counts and entering corrected values."""
    with patch("builtins.input", side_effect=["n", "15", "405"]):
        c, s = confirm_counts_with_user(14, 399)
        assert (c, s) == (15, 405)


def test_confirm_counts_with_user_auto_confirm():
    """Test auto_confirm bypasses input prompt."""
    with patch("builtins.input") as mock_input:
        c, s = confirm_counts_with_user(14, 399, auto_confirm=True)
        mock_input.assert_not_called()
        assert (c, s) == (14, 399)


def test_resolve_model_name_latest_and_pro():
    """Test resolving --latest, --pro, and latest aliases."""
    assert resolve_model_name(is_latest=True) == "gemini-3.8-flash"
    assert resolve_model_name(is_pro=True) == "gemini-2.5-pro"
    assert resolve_model_name("flash-latest") == "gemini-flash-latest"
    assert resolve_model_name("pro-latest") == "gemini-pro-latest"


def test_parse_json_response_handles_list_payloads():
    """Test that _parse_json_response always returns a dict even if Gemini returns a JSON list."""
    assert _parse_json_response('[{"postal": {"v": {"1": 5}}}]') == {"postal": {"v": {"1": 5}}}
    assert _parse_json_response('[{"sl_no": 1, "ps_no": "1"}]') == {"stations": [{"sl_no": 1, "ps_no": "1"}]}
    assert _parse_json_response('[]') == {}


def test_resolve_counts_from_meta():
    """Test resolving missing counts from existing JSON meta while respecting CLI overrides."""
    meta = {"total_candidates": 14, "total_stations": 399}
    assert _resolve_counts_from_meta(meta, None, None) == (14, 399)
    assert _resolve_counts_from_meta(meta, 15, None) == (15, 399)
    assert _resolve_counts_from_meta({}, None, None) == (None, None)


def test_extract_polling_data_skips_detection_when_json_has_counts(tmp_path):
    """Test that existing JSON with saved counts skips _detect_counts_from_pdf and confirmation."""
    ac_dir = tmp_path / "AC009"
    ac_dir.mkdir()
    out_file = ac_dir / "009.json"
    out_file.write_text(
        json.dumps(
            {
                "meta": {"total_candidates": 2, "total_stations": 1},
                "candidates": {"1": "A", "2": "B"},
                "stations": [{"sl_no": 1, "ps_no": "1", "v": {"1": 10, "2": 20}}],
                "postal": {"v": {"1": 1, "2": 1}, "total": 2},
                "polling_station_summary": {"v": {"1": 10, "2": 20}, "total": 30},
                "total_votes": {"v": {"1": 11, "2": 21}, "total": 32},
            }
        )
    )

    with patch("polling_station.polling_station_extracter.ASSETS_DIR", str(tmp_path)), \
         patch("polling_station.polling_station_extracter.ensure_api_keys", return_value=["k1"]), \
         patch("polling_station.polling_station_extracter._detect_counts_from_pdf") as mock_det, \
         patch("polling_station.polling_station_extracter.confirm_counts_with_user") as mock_conf:
        res = extract_polling_data("dummy.pdf", ac_id=9)
        mock_det.assert_not_called()
        mock_conf.assert_not_called()
        assert res["meta"]["total_candidates"] == 2
        assert res["meta"]["total_stations"] == 1


def test_extract_polling_data_saves_counts_on_first_run(tmp_path):
    """Test that confirmed counts are saved to JSON immediately on first run before chunk loop."""
    with patch("polling_station.polling_station_extracter.ASSETS_DIR", str(tmp_path)), \
         patch("polling_station.polling_station_extracter.ensure_api_keys", return_value=["k1"]), \
         patch("polling_station.polling_station_extracter._detect_counts_from_pdf", return_value=(14, 399, None, None, 0)), \
         patch("polling_station.polling_station_extracter.confirm_counts_with_user", return_value=(14, 399)), \
         patch("polling_station.polling_station_extracter._run_extraction_loop", side_effect=RuntimeError("abort_loop")):
        with pytest.raises(RuntimeError, match="abort_loop"):
            extract_polling_data("dummy.pdf", ac_id=10)

    saved_file = tmp_path / "AC010" / "010.json"
    assert saved_file.exists()
    data = json.loads(saved_file.read_text())
    assert data["meta"]["total_candidates"] == 14
    assert data["meta"]["total_stations"] == 399


def test_verify_and_rerun_missing_sl_nos():
    """Test that _verify_and_rerun_mismatched_stations reruns ranges for missing sl_no gaps."""
    stations = [
        {"sl_no": 1, "ps_no": "1", "v": {"1": 10}},
        {"sl_no": 3, "ps_no": "3", "v": {"1": 30}},
    ]
    candidates = {"1": "Candidate A"}

    def fake_rerun(targets, chat, file_up, keys, ki, pdf_path, tpl, all_st, cand, exp, st_cnt, **kwargs):
        assert targets == [2]
        all_st.append({"sl_no": 2, "ps_no": "2", "v": {"1": 20}})
        return chat, file_up, ki

    with patch("polling_station.polling_station_extracter._rerun_mismatched_ranges", side_effect=fake_rerun) as mock_rerun:
        _verify_and_rerun_mismatched_stations(
            chat=None,
            file_upload=None,
            keys=["k1"],
            key_index=0,
            pdf_path="AC009.pdf",
            prompt_template="Extract {{START_PS}} to {{END_PS}}",
            all_stations=stations,
            candidates=candidates,
            candidates_count=1,
            station_count=3,
            max_retries=2,
        )
        mock_rerun.assert_called_once()
        assert [s["sl_no"] for s in stations] == [1, 2, 3]


def test_replace_or_append_station_matches_by_sl_no_first():
    """Test that _replace_or_append_station matches by sl_no when present without clobbering other rows."""
    stations = [
        {"sl_no": 271, "ps_no": 177, "v": {"1": 10}},
    ]
    # Even if rerun mislabeled ps_no=177 on sl_no=277, sl_no=271 must NOT be overwritten.
    _replace_or_append_station(stations, {"sl_no": 277, "ps_no": 177, "v": {"1": 20}})
    assert len(stations) == 2
    assert stations[0]["sl_no"] == 271
    assert stations[1]["sl_no"] == 277

    # Matching sl_no=271 updates it in place.
    _replace_or_append_station(stations, {"sl_no": 271, "ps_no": 177, "v": {"1": 99}})
    assert len(stations) == 2
    assert stations[0]["v"] == {"1": 99}


def test_deduplicate_and_check_stations():
    """Test removing duplicate sl_no entries and reporting duplicate ps_no values."""
    stations = [
        {"sl_no": 47, "ps_no": "16", "total": 0},
        {"sl_no": 47, "ps_no": "24A", "total": 392},
        {"sl_no": 48, "ps_no": "24A", "total": 400},
    ]
    deduped, removed_sls, dup_ps = deduplicate_and_check_stations(stations)
    assert len(deduped) == 2
    assert removed_sls == [47]
    # Preferred non-zero total for sl_no=47, and ps_no='24A' is flagged as duplicate across sl_no 47 & 48
    assert deduped[0]["total"] == 392
    assert dup_ps == ["24A"]


def test_update_extracted_data_merges_meta_when_counts_prepopulated():
    """Test that _update_extracted_data merges meta fields even when total_stations/candidates exist."""
    from polling_station.polling_station_extracter import _update_extracted_data

    meta = {"total_stations": 461, "total_candidates": 23}
    cand = {}
    all_st = []
    state = {"postal_data": None, "summary_data": None, "total_votes_data": None}
    chunk_data = {
        "meta": {
            "election": "TN Assembly Election 2021",
            "form": "Form 20",
            "state": "Tamil Nadu",
            "year": 2021,
            "ac_no": 26,
            "ac_name": "VELACHERY",
            "total_stations": 999,  # should not overwrite pre-populated value
        },
        "candidates": {"1": "A"},
        "stations": [],
    }
    _update_extracted_data(chunk_data, all_st, cand, meta, state)
    assert meta["ac_name"] == "VELACHERY"
    assert meta["ac_no"] == 26
    assert meta["year"] == 2021
    assert meta["total_stations"] == 461


def test_station_already_exists_allows_distinct_sl_no_with_dup_ps():
    """Test that distinct sl_no rows are not silently dropped even if ps_no collides."""
    from polling_station.polling_station_extracter import _station_already_exists

    existing = [{"sl_no": 104, "ps_no": "104", "ps": "104"}]
    assert _station_already_exists(existing, 104, "104") is True
    assert _station_already_exists(existing, 105, "104") is False
    assert _station_already_exists(existing, None, "104") is True


def test_find_row_math_mismatches_nota_excluded_and_included():
    """Test row-level horizontal math verification under both NOTA conventions."""
    from polling_station.polling_station_extracter import find_row_math_mismatches

    # Convention 1: valid excludes NOTA (total = valid + rej + nota)
    stations_excl = [
        {"sl_no": 1, "ps_no": "1", "v": {"1": 100, "2": 50}, "valid": 150, "rej": 0, "nota": 5, "total": 155},
        {"sl_no": 2, "ps_no": "2", "v": {"1": 100, "2": 40}, "valid": 150, "rej": 0, "nota": 5, "total": 155},
    ]
    targets, errors = find_row_math_mismatches(stations_excl)
    assert targets == [2]
    assert len(errors) == 1
    assert errors[0]["expected_valid"] == 140

    # Convention 2: valid includes NOTA (total = valid + rej)
    stations_incl = [
        {"sl_no": 1, "ps_no": "1", "v": {"1": 100, "2": 50}, "valid": 155, "rej": 0, "nota": 5, "total": 155},
        {"sl_no": 2, "ps_no": "2", "v": {"1": 80, "2": 20}, "valid": 103, "rej": 0, "nota": 3, "total": 103},
    ]
    targets_incl, errors_incl = find_row_math_mismatches(stations_incl)
    assert targets_incl == []
    assert errors_incl == []


def test_find_column_sum_mismatches():
    """Test vertical column sum verification against polling_station_summary."""
    from polling_station.polling_station_extracter import find_column_sum_mismatches

    stations = [
        {"sl_no": 1, "ps_no": "1", "v": {"1": 100, "2": 50}, "valid": 150, "rej": 0, "nota": 5, "total": 155},
        {"sl_no": 2, "ps_no": "2", "v": {"1": 200, "2": 60}, "valid": 260, "rej": 0, "nota": 3, "total": 263},
    ]
    good_summary = {"v": {"1": 300, "2": 110}, "valid": 410, "rej": 0, "nota": 8, "total": 418}
    assert find_column_sum_mismatches(stations, good_summary)["matches"] is True

    bad_summary = {"v": {"1": 310, "2": 110}, "valid": 420, "rej": 0, "nota": 8, "total": 428}
    res = find_column_sum_mismatches(stations, bad_summary)
    assert res["matches"] is False
    assert res["candidate_diffs"]["1"]["diff"] == -10
    assert res["field_diffs"]["total"]["diff"] == -10


def test_find_sequence_anomalies():
    """Test detection of ps_no jumps, sl_no < ps_no, and duplicate ps_no."""
    from polling_station.polling_station_extracter import find_sequence_anomalies

    stations = [
        {"sl_no": 1, "ps_no": "1"},
        {"sl_no": 2, "ps_no": "1"},      # duplicate ps_no + jump back on next
        {"sl_no": 3, "ps_no": "5"},      # ps_jump 1 -> 5 and sl_no (3) < ps_no (5)
    ]
    targets, anomalies = find_sequence_anomalies(stations)
    types = {a["type"] for a in anomalies}
    assert "duplicate_ps" in types
    assert "ps_jump" in types
    assert "sl_lt_ps" in types
    assert set(targets) == {1, 2, 3}


def test_verify_extraction_data_pass_and_needs_review():
    """Test end-to-end verify_extraction_data status reporting."""
    from polling_station.polling_station_extracter import verify_extraction_data

    payload = {
        "meta": {"total_stations": 2, "total_candidates": 2},
        "candidates": {"1": "A", "2": "B"},
        "stations": [
            {"sl_no": 1, "ps_no": "1", "v": {"1": 10, "2": 20}, "valid": 30, "rej": 0, "nota": 1, "total": 31},
            {"sl_no": 2, "ps_no": "2", "v": {"1": 15, "2": 25}, "valid": 40, "rej": 0, "nota": 2, "total": 42},
        ],
        "polling_station_summary": {"v": {"1": 25, "2": 45}, "valid": 70, "rej": 0, "nota": 3, "total": 73},
        "postal": {"v": {"1": 1, "2": 1}, "valid": 2, "rejected": 0, "nota": 0, "total": 2},
    }
    assert verify_extraction_data(payload)["status"] == "PASS"

    payload["stations"][1]["v"]["1"] = 99
    assert verify_extraction_data(payload)["status"] == "NEEDS_REVIEW"


def test_verify_and_rerun_catches_row_math_and_dup_ps():
    """Test _verify_and_rerun_mismatched_stations reruns row-math and duplicate-ps targets."""
    from polling_station.polling_station_extracter import _verify_and_rerun_mismatched_stations

    stations = [
        {"sl_no": 1, "ps_no": "1", "v": {"1": 10}, "valid": 10, "rej": 0, "nota": 0, "total": 10},
        {"sl_no": 2, "ps_no": "1", "v": {"1": 99}, "valid": 20, "rej": 0, "nota": 0, "total": 20},
    ]
    candidates = {"1": "Candidate A"}

    def fake_rerun(targets, chat, file_up, keys, ki, pdf_path, tpl, all_st, cand, exp, st_cnt, **kwargs):
        assert 2 in targets
        all_st[1] = {"sl_no": 2, "ps_no": "2", "v": {"1": 20}, "valid": 20, "rej": 0, "nota": 0, "total": 20}
        return chat, file_up, ki

    with patch("polling_station.polling_station_extracter._rerun_mismatched_ranges", side_effect=fake_rerun) as mock_rerun:
        _verify_and_rerun_mismatched_stations(
            chat=None,
            file_upload=None,
            keys=["k1"],
            key_index=0,
            pdf_path="AC040.pdf",
            prompt_template="Extract {{START_PS}} to {{END_PS}}",
            all_stations=stations,
            candidates=candidates,
            candidates_count=1,
            station_count=2,
            max_retries=2,
        )
    assert mock_rerun.call_count == 1
    assert stations[1]["ps_no"] == "2"
    assert stations[1]["v"]["1"] == 20


def test_expand_shifted_targets_fills_span_between_dup_and_jump():
    """Test that _expand_shifted_targets fills the shifted block between duplicate_ps and ps_jump."""
    from polling_station.polling_station_extracter import _expand_shifted_targets

    anomalies = [
        {"type": "duplicate_ps", "ps_no": "79M", "sl_nos": [91, 96]},
        {"type": "ps_jump", "prev_sl": 147, "prev_ps": 119, "curr_sl": 148, "curr_ps": "123M"},
    ]
    expanded = _expand_shifted_targets([91, 96, 147, 148], anomalies)
    assert expanded == list(range(91, 149))


def test_build_range_diagnostics_includes_neighbor_anchors():
    """Test that _build_range_diagnostics includes prev/next ps_no anchors for duplicates."""
    from polling_station.polling_station_extracter import _build_range_diagnostics

    stations = [
        {"sl_no": 199, "ps_no": "131"},
        {"sl_no": 200, "ps_no": "12"},
        {"sl_no": 201, "ps_no": "132"},
    ]
    anomalies = [{"type": "duplicate_ps", "ps_no": "12", "sl_nos": [12, 200]}]
    diag = _build_range_diagnostics(200, 200, [], anomalies, all_stations=stations)
    assert diag is not None
    assert "sl_no 199 has ps_no='131'" in diag
    assert "sl_no 201 has ps_no='132'" in diag
    assert "Duplicate ps_no='12'" in diag


def test_rerun_mismatched_ranges_rolls_back_worse_result():
    """Test that _rerun_mismatched_ranges rolls back if the rerun increases verification errors."""
    from polling_station.polling_station_extracter import _rerun_mismatched_ranges

    all_stations = [
        {"sl_no": 1, "ps_no": "1", "v": {"1": 10}, "valid": 10, "rej": 0, "nota": 0, "total": 10},
        {"sl_no": 2, "ps_no": "2", "v": {"1": 20}, "valid": 20, "rej": 0, "nota": 0, "total": 20},
        {"sl_no": 3, "ps_no": "3", "v": {"1": 30}, "valid": 30, "rej": 0, "nota": 0, "total": 30},
    ]
    candidates = {"1": "Candidate A"}
    worse_payload = {
        "stations": [
            {"sl_no": 2, "ps_no": "99", "v": {"1": 999}, "valid": 20, "rej": 0, "nota": 0, "total": 20}
        ]
    }

    with patch(
        "polling_station.polling_station_extracter._extract_rerun_range",
        return_value=(worse_payload, None, None, 0),
    ):
        _rerun_mismatched_ranges(
            [2], None, None, ["k1"], 0, "AC046.pdf", "Extract {{START_PS}} to {{END_PS}}",
            all_stations, candidates, 1, 3,
        )

    assert all_stations[1]["ps_no"] == "2"
    assert all_stations[1]["v"]["1"] == 20


def test_rerun_fallback_models_exclude_pro_latest():
    """Test that RERUN_FALLBACK_MODELS prioritizes flash models and avoids 429-prone pro-latest."""
    from polling_station.polling_station_extracter import (
        RERUN_FALLBACK_MODELS,
        _get_candidate_models,
    )

    models = _get_candidate_models(None, "gemini-3.8-flash", fallback_models=RERUN_FALLBACK_MODELS)
    assert models[0] == "gemini-3.8-flash"
    assert "gemini-pro-latest" not in models
    assert "gemini-3.5-flash-lite" in models


def test_try_extract_chunk_429_falls_back_before_exhausted():
    """Test that 429 on one model falls back to the next model instead of aborting."""
    mock_chat = MagicMock()
    mock_chat._model = "gemini-3.8-flash"
    mock_file = MagicMock()
    mock_response = MagicMock()
    mock_response.text = '{"stations": [{"ps": 1, "v": {"1": 100}}]}'

    with patch("polling_station.polling_station_extracter._send_gemini_request") as mock_send:
        mock_send.side_effect = [
            Exception("429 RESOURCE_EXHAUSTED: Quota exceeded for 3.8-flash"),
            mock_response,
        ]
        data, is_exhausted = _try_extract_chunk(mock_chat, mock_file, "prompt", ["k1"], 0)
        assert data is not None
        assert is_exhausted is False
        assert mock_send.call_count == 2


def test_extract_digital_pages_with_pdfplumber_digital_and_scanned():
    """Test pdfplumber extracts digital pages and skips scanned (empty-text) pages."""
    from polling_station.polling_station_extracter import extract_digital_pages_with_pdfplumber

    digital_table = [
        ["Sl.No.", "Serial No. of Polling Station", "No. of Valid votes cast in favour of", None, "Total of valid votes", "No. of rejected votes", "Votes for NOTA", "Total"],
        [None, None, "CAND A", "CAND B", None, None, None, None],
        ["1", "2", "3", "4", "5", "6", "7", "8"],
        ["1", "1", "100", "50", "150", "0", "5", "155"],
        ["2", "2", "200", "80", "280", "0", "3", "283"],
    ]

    page_digital = MagicMock()
    page_digital.extract_text.return_value = "Sl.No. Serial No. of Polling Station ..."
    page_digital.extract_tables.return_value = [digital_table]

    page_scanned = MagicMock()
    page_scanned.extract_text.return_value = ""
    page_scanned.extract_tables.return_value = []

    mock_pdf = MagicMock()
    mock_pdf.pages = [page_digital, page_scanned]
    mock_pdf.__enter__.return_value = mock_pdf
    mock_pdf.__exit__.return_value = False

    all_st, cand, state = [], {}, {}
    with patch("pdfplumber.open", return_value=mock_pdf):
        dig, tot = extract_digital_pages_with_pdfplumber("dummy.pdf", all_st, cand, state)

    assert dig == 1
    assert tot == 2
    assert len(all_st) == 2
    assert all_st[0]["ps_no"] == "1"
    assert all_st[0]["v"] == {"1": 100, "2": 50}
    assert len(cand) == 2


def test_pdfplumber_rotated_headers_and_nota_before_valid():
    """Test pdfplumber detects rotated NOTA inside candidate block before Total of valid votes."""
    from polling_station.polling_station_extracter import _identify_pdfplumber_columns, _parse_pdfplumber_page_tables

    table = [
        [".O\nN\n.L\nS", ".o\nN\nn\no\nit\na\nt\nS\ng\nn\nillo\nP", "Name", "No. of valid votes cast in favour of", None, None, "s\ne\nt\no\nv\nd\nila\nv\nfo\nla\nt\no\nT", "s\ne\nt\no\nV\nd\ne\nt\nc\ne\nje\nr\nfo\n.o\nN", "la\nt\no\nT"],
        [None, None, None, "A\n.d\nn\na\nC", "B\n.d\nn\na\nC", "E\nV\nO\nB\nA\nE\nH\nT\nF\nO\nE\nN\nO\nN", None, None, None],
        ["[1]", "[2]", "[3]", "[4]", "[5]", "[6]", "[7]", "[8]", "[9]"],
        ["1", "1", "GOVT SCHOOL", "156", "467", "7", "630", "0", "630"],
    ]

    col_map = _identify_pdfplumber_columns(table)
    assert col_map is not None
    assert len(col_map["cand_indices"]) == 2
    assert col_map["trailing"]["nota"] == 5
    assert col_map["trailing"]["valid"] == 6

    stations, _, _ = _parse_pdfplumber_page_tables([table], None)
    assert len(stations) == 1
    assert stations[0]["v"] == {"1": 156, "2": 467}
    assert stations[0]["nota"] == 7
    assert stations[0]["valid"] == 630
    assert stations[0]["total"] == 630


def test_enrich_candidates_with_ai_replaces_reversed_names_and_adds_party():
    """Test AI enrichment replaces reversed pdfplumber names and adds party/party_short."""
    from polling_station.polling_station_extracter import (
        _candidates_need_ai_enrichment,
        _enrich_candidates_with_ai,
    )

    cand = {"1": {"name": "S.M.UNNAKANIAN"}, "2": {"name": "S.JARNAGUS"}}
    meta = {"total_candidates": 2}
    assert _candidates_need_ai_enrichment(cand) is True

    ai_payload = {
        "meta": {"ac_no": 62, "ac_name": "KILPENNATHUR", "year": 2021},
        "candidates": {
            "1": {"name": "NAINAKANNU.M.S", "party": "Dravida Munnetra Kazhagam", "party_short": "dmk"},
            "2": {"name": "SUGANRAJ.S", "party": "All India Anna Dravida Munnetra Kazhagam", "party_short": "aiadmk"},
        },
    }

    with patch(
        "polling_station.polling_station_extracter._extract_rerun_range",
        return_value=(ai_payload, None, None, 0),
    ):
        _enrich_candidates_with_ai(None, None, ["k1"], 0, "AC062.pdf", cand, meta, 2)

    assert cand["1"]["name"] == "NAINAKANNU.M.S"
    assert cand["1"]["party_short"] == "dmk"
    assert cand["2"]["party"] == "All India Anna Dravida Munnetra Kazhagam"
    assert meta["ac_name"] == "KILPENNATHUR"
    assert _candidates_need_ai_enrichment(cand) is False


def test_pdfplumber_extracts_electors_when_present():
    """Test pdfplumber extracts rotated Total Electors column when present."""
    from polling_station.polling_station_extracter import _parse_pdfplumber_page_tables

    table = [
        [".ON\n.LS", ".oN\nnoitatS\ngnilloP", "emaN\nnoitatS\ngnilloP", "srotcelE\nlatoT", "No. of valid votes cast in favour of", None, "setov\ndilav\nfo\nlatoT", "setoV\ndetcejer\nfo\n.oN", "noitpO\nATON\nrof\nsetoV", "latoT"],
        [None, None, None, None, "A\n.d\nn\na\nC", "B\n.d\nn\na\nC", None, None, None, None],
        ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
        ["1", "1", "GOVT SCHOOL", "956", "436", "253", "689", "0", "13", "702"],
    ]

    stations, col_map, _ = _parse_pdfplumber_page_tables([table], None)
    assert col_map is not None
    assert col_map["electors_idx"] == 3
    assert len(stations) == 1
    assert stations[0]["electors"] == 956
    assert stations[0]["nota"] == 13
    assert stations[0]["total"] == 702


def test_pdfplumber_skips_full_width_banner_rows_for_sl_no():
    """Test full-width banner rows (Assembly Constituency...) do not hide Sl. No. column."""
    from polling_station.polling_station_extracter import _identify_pdfplumber_columns

    table = [
        ["FORM 20 - FINAL RESULT SHEET -PART - I", None, None, None, None, None, None],
        ["No. & Name of the Assembly Constituency: 153-NEYVELI ASSEMBLY CONSTITUENCY", None, None, None, None, None, None],
        [".ON\n.LS", ".oN\nnoitatS\ngnilloP", "srotcelE\nlatoT", "C.A", "C.B", "noitpO\nATON\nrof\nsetoV", "latoT"],
        ["1", "2", "3", "4", "5", "6", "7"],
        ["13", "10M", "566", "100", "200", "5", "305"],
    ]

    col_map = _identify_pdfplumber_columns(table)
    assert col_map is not None
    assert col_map["sl_idx"] == 0
    assert col_map["ps_idx"] == 1
    assert col_map["electors_idx"] == 2


def test_pdfplumber_none_of_above_and_noncontiguous_col_numbers():
    """Test pdfplumber detects 'None of Above' (without 'the') and skips non-contiguous col index rows."""
    from polling_station.polling_station_extracter import _identify_pdfplumber_columns, _parse_pdfplumber_page_tables

    table = [
        [".ON\n.LS", ".oN\nnoitatS\ngnilloP", "srotcelE\nlatoT", "No. of valid votes cast in favour of", None, "tnednepednI", "setov\ndilav\nfo\nlatoT", "latoT"],
        [None, None, None, "A.C", "B.C", "evobA\nfo\nenoN", None, None],
        ["1", "2", "3", "4", "5", "19", "33", "35"],
        ["1", "1", "713", "224", "284", "3", "511", "511"],
    ]

    col_map = _identify_pdfplumber_columns(table)
    assert col_map is not None
    assert len(col_map["cand_indices"]) == 2
    assert col_map["trailing"]["nota"] == 5

    stations, _, _ = _parse_pdfplumber_page_tables([table], None)
    assert len(stations) == 1
    assert stations[0]["sl_no"] == 1
    assert stations[0]["ps_no"] == "1"
    assert stations[0]["electors"] == 713
    assert stations[0]["nota"] == 3
    assert stations[0]["v"] == {"1": 224, "2": 284}


def test_pdfplumber_assigns_incremental_sl_no_across_pages_when_absent():
    """Test pdfplumber assigns continuous incremental sl_no across pages when PDF lacks Sl. No. column."""
    from polling_station.polling_station_extracter import extract_digital_pages_with_pdfplumber

    page1_table = [
        ["Serial No. of Polling Station", "No. of Valid votes cast in favour of", None, "Total of valid votes", "No. of rejected votes", "Votes for NOTA", "Total"],
        [None, "CAND A", "CAND B", None, None, None, None],
        ["1", "2", "3", "4", "5", "6", "7"],
        ["1", "100", "50", "150", "0", "5", "155"],
        ["2", "200", "80", "280", "0", "3", "283"],
    ]
    page2_table = [
        ["Serial No. of Polling Station", "No. of Valid votes cast in favour of", None, "Total of valid votes", "No. of rejected votes", "Votes for NOTA", "Total"],
        [None, "CAND A", "CAND B", None, None, None, None],
        ["2A", "120", "60", "180", "0", "2", "182"],
        ["3", "140", "70", "210", "0", "4", "214"],
    ]

    p1 = MagicMock()
    p1.extract_text.return_value = "Serial No. of Polling Station ..."
    p1.extract_tables.return_value = [page1_table]

    p2 = MagicMock()
    p2.extract_text.return_value = "Serial No. of Polling Station ..."
    p2.extract_tables.return_value = [page2_table]

    mock_pdf = MagicMock()
    mock_pdf.pages = [p1, p2]
    mock_pdf.__enter__.return_value = mock_pdf
    mock_pdf.__exit__.return_value = False

    all_st, cand, state = [], {}, {}
    with patch("pdfplumber.open", return_value=mock_pdf):
        dig, tot = extract_digital_pages_with_pdfplumber("dummy.pdf", all_st, cand, state)

    assert dig == 2
    assert tot == 2
    assert [(s["sl_no"], s["ps_no"]) for s in all_st] == [
        (1, "1"),
        (2, "2"),
        (3, "2A"),
        (4, "3"),
    ]


def test_update_stations_and_replace_assign_incremental_sl_no_when_missing():
    """Test _update_stations and _replace_or_append_station assign/preserve incremental sl_no."""
    from polling_station.polling_station_extracter import (
        _replace_or_append_station,
        _update_stations,
    )

    all_st = []
    state = {}
    added = _update_stations(
        [
            {"ps_no": "1", "v": {"1": 10}, "total": 10},
            {"ps_no": "1A", "v": {"1": 20}, "total": 20},
        ],
        all_st,
        state,
    )
    assert added == 2
    assert [(s["sl_no"], s["ps_no"]) for s in all_st] == [(1, "1"), (2, "1A")]

    # Updating an existing station by ps_no without sl_no preserves its assigned sl_no
    _replace_or_append_station(all_st, {"ps_no": "1A", "v": {"1": 25}, "total": 25})
    assert all_st[1]["sl_no"] == 2
    assert all_st[1]["total"] == 25

    # Appending a new station without sl_no gets the next incremental sl_no
    _replace_or_append_station(all_st, {"ps_no": "2", "v": {"1": 30}, "total": 30})
    assert [(s["sl_no"], s["ps_no"]) for s in all_st] == [(1, "1"), (2, "1A"), (3, "2")]


def test_sl_no_not_fabricated_when_sl_column_present():
    """Test incremental sl_no is NOT fabricated when the Sl. No. column exists in the PDF/chunk."""
    from polling_station.polling_station_extracter import _parse_pdfplumber_page_tables, _update_stations

    table_with_sl_col = [
        ["Sl.No.", "Serial No. of Polling Station", "No. of Valid votes cast in favour of", None, "Total of valid votes", "No. of rejected votes", "Votes for NOTA", "Total"],
        [None, None, "CAND A", "CAND B", None, None, None, None],
        ["1", "2", "3", "4", "5", "6", "7", "8"],
        ["1", "1", "100", "50", "150", "0", "5", "155"],
        ["", "2", "200", "80", "280", "0", "3", "283"],
    ]
    stations, col_map, _ = _parse_pdfplumber_page_tables([table_with_sl_col], None)
    assert col_map is not None and col_map["sl_idx"] == 0
    assert stations[0]["sl_no"] == 1
    assert stations[1]["sl_no"] is None

    all_st = []
    _update_stations(
        [
            {"sl_no": 1, "ps_no": "1", "v": {"1": 10}, "total": 10},
            {"ps_no": "2", "v": {"1": 20}, "total": 20},
        ],
        all_st,
        {},
    )
    assert all_st[0]["sl_no"] == 1
    assert all_st[1].get("sl_no") is None













