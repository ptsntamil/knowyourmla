#!/usr/bin/env python3
"""Extract Form-20 polling station results using Gemini AI."""

import os
import re
import json
import time
import argparse
from typing import Dict, List, Any, Optional, Tuple, Union
from unittest.mock import MagicMock

import requests
from google import genai
from google.genai import types
from json_repair import repair_json

# Configuration
BASE_URL = "https://www.elections.tn.gov.in/Form20_TNLA2021.aspx"
ASSETS_DIR = "/Users/ideas2it/Projects/personal/knowyourmla/scraper/assets/2021/ac/polling"
PDF_DIR = os.path.join(ASSETS_DIR, "pdf")
PROMPT_FILE = "/Users/ideas2it/Projects/personal/knowyourmla/scraper/assets/polling_extraction_prompt.txt"
DEFAULT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.1-flash-lite")
FALLBACK_MODELS = ["gemini-3.1-flash-lite", "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"]
RERUN_FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-flash-latest", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]

MODEL_ALIASES = {
    "latest": "gemini-3.8-flash",
    "flash": "gemini-3.8-flash",
    "3.8": "gemini-3.8-flash",
    "3.8-flash": "gemini-3.8-flash",
    "3.8 flash": "gemini-3.8-flash",
    "lite": "gemini-3.1-flash-lite",
    "light": "gemini-3.1-flash-lite",
    "3.1-lite": "gemini-3.1-flash-lite",
    "3.1-light": "gemini-3.1-flash-lite",
    "3.1 lite": "gemini-3.1-flash-lite",
    "3.1 light": "gemini-3.1-flash-lite",
    "3.1": "gemini-3.1-flash-lite",
    "flash-lite": "gemini-3.1-flash-lite",
    "flash-light": "gemini-3.1-flash-lite",
    "3.1-flash-lite": "gemini-3.1-flash-lite",
    "3.1-flash-light": "gemini-3.1-flash-lite",
    "2.5": "gemini-2.5-flash",
    "2.5-flash": "gemini-2.5-flash",
    "2.5 flash": "gemini-2.5-flash",
    "pro": "gemini-2.5-pro",
    "2.5-pro": "gemini-2.5-pro",
    "flash-latest": "gemini-flash-latest",
    "pro-latest": "gemini-pro-latest",
}


def resolve_model_name(
    model_arg: Optional[str] = None,
    is_lite: bool = False,
    is_latest: bool = False,
    is_pro: bool = False,
) -> str:
    """Resolves CLI model argument or flag shortcuts to canonical Gemini model identifier.

    Args:
        model_arg: Explicit model string or alias (e.g. 'latest', 'pro', '3.1-lite', 'gemini-3.8-flash').
        is_lite: Boolean shortcut flag to select 3.1 lite model.
        is_latest: Boolean shortcut flag to select latest flash model.
        is_pro: Boolean shortcut flag to select pro model for higher accuracy.

    Returns:
        Canonical model identifier string.
    """
    if is_lite:
        return "gemini-3.1-flash-lite"
    if is_latest:
        return "gemini-3.8-flash"
    if is_pro:
        return "gemini-2.5-pro"

    val = (model_arg or "").strip().lower()
    if not val:
        return DEFAULT_MODEL

    return MODEL_ALIASES.get(val, model_arg.strip())


def get_all_api_keys() -> List[str]:
    """Retrieves all available Gemini API keys from environment variables.

    Returns:
        List of valid API key strings.
    """
    key = os.environ.get("GOOGLE_GEMINI_API_KEY")
    return [key.strip()] if key and key.strip() else []


def ensure_api_keys() -> List[str]:
    """Retrieves API keys, attempting to load from local environment files if missing.

    Returns:
        List of valid API key strings.

    Raises:
        ValueError: If no valid Gemini API key is configured.
    """
    keys = get_all_api_keys()
    if keys:
        return keys

    try:
        from dotenv import load_dotenv

        search_dirs = [
            os.path.join(os.path.dirname(__file__), "..", ".env.local"),
            os.path.join(os.path.dirname(__file__), "..", "..", ".env.local"),
            ".env.local",
            ".env",
        ]
        for env_path in search_dirs:
            if os.path.exists(env_path):
                load_dotenv(dotenv_path=env_path)
                break
        keys = get_all_api_keys()
    except ImportError:
        pass

    if not keys:
        raise ValueError("GOOGLE_GEMINI_API_KEY environment variable is not set.")
    return keys


def get_pdf_link(ac_id: Union[int, str]) -> str:
    """Finds the PDF link for a given constituency ID from the TN Elections website.

    Args:
        ac_id: Constituency number/ID.

    Returns:
        The URL of the Form-20 PDF.

    Raises:
        ValueError: If the PDF link cannot be found.
    """
    print(f"[*] Fetching Form 20 page to find link for AC {ac_id}...")
    response = requests.get(BASE_URL, timeout=30)
    response.raise_for_status()
    ac_pattern = f"AC{int(ac_id):03d}.pdf"

    match = re.search(fr"https?://www.elections.tn.gov.in/Form20_TNLA2026/dt\d+/{ac_pattern}", response.text)
    if match:
        return match.group(0)

    match = re.search(fr"/Form20_TNLA2026/dt\d+/{ac_pattern}", response.text)
    if match:
        return "https://www.elections.tn.gov.in" + match.group(0)

    match = re.search(fr'href="([^"]*?{ac_pattern})"', response.text)
    if match:
        link = match.group(1)
        if not link.startswith("http"):
            link = "https://www.elections.tn.gov.in" + (link if link.startswith("/") else "/" + link)
        return link

    raise ValueError(f"Could not find PDF link for constituency {ac_id}")


def get_ac_dir(ac_id: Union[int, str]) -> str:
    """Returns the per-constituency directory (e.g. .../AC030) for PDF and JSON output."""
    return os.path.join(ASSETS_DIR, f"AC{int(ac_id):03d}")


def download_pdf(url: str, ac_id: Union[int, str], force: bool = False) -> str:
    """Downloads the PDF and returns the local path.

    Args:
        url: Direct link to the Form-20 PDF.
        ac_id: Constituency number/ID.
        force: If True, re-downloads even if the PDF exists locally.

    Returns:
        Local path where the PDF was saved.
    """
    ac_dir = get_ac_dir(ac_id)
    os.makedirs(ac_dir, exist_ok=True)
    dest_path = os.path.join(ac_dir, f"AC{int(ac_id):03d}.pdf")
    if not force and os.path.exists(dest_path) and os.path.getsize(dest_path) > 0:
        print(f"[*] Local PDF already exists at {dest_path}. Skipping download.")
        return dest_path

    print(f"[*] Downloading PDF from {url} to {dest_path}...")
    response = requests.get(url, stream=True, timeout=60)
    response.raise_for_status()
    with open(dest_path, "wb") as f:
        for chunk in response.iter_content(chunk_size=8192):
            f.write(chunk)
    print("[+] Download complete.")
    return dest_path


def get_pdf_path(
    ac_id: Union[int, str],
    force: bool = False,
    pdf_path: Optional[str] = None,
) -> str:
    """Gets local PDF path, downloading from website only if needed or forced.

    Args:
        ac_id: Constituency number/ID.
        force: If True, always re-downloads a fresh copy from the website.
        pdf_path: Optional explicit path to the local PDF file.

    Returns:
        Local path where the PDF is available.
    """
    if pdf_path and os.path.exists(pdf_path):
        return os.path.abspath(pdf_path)

    ac_pdf_path = os.path.join(get_ac_dir(ac_id), f"AC{int(ac_id):03d}.pdf")
    if not force and os.path.exists(ac_pdf_path) and os.path.getsize(ac_pdf_path) > 0:
        print(f"[*] Local PDF already exists at {ac_pdf_path}. Skipping download.")
        return ac_pdf_path

    legacy_path = os.path.join(PDF_DIR, f"AC{int(ac_id):03d}.pdf")
    if not force and os.path.exists(legacy_path) and os.path.getsize(legacy_path) > 0:
        print(f"[*] Local PDF already exists at {legacy_path}. Skipping download.")
        return legacy_path

    url = get_pdf_link(ac_id)
    return download_pdf(url, ac_id, force=force)


def _init_gemini_chat(
    api_keys: List[str],
    key_index: int,
    pdf_path: str,
    model: str = DEFAULT_MODEL,
) -> Tuple[Optional[genai.Client], Optional[Any], Optional[Any]]:
    """Initializes Gemini client and chat session with timing diagnostics.

    Args:
        api_keys: List of Gemini API keys.
        key_index: Index of API key to use.
        pdf_path: Local path to the PDF to upload.
        model: Gemini model identifier.

    Returns:
        Tuple of (client, file_upload, chat_session) or (None, None, None).
    """
    if key_index >= len(api_keys):
        return None, None, None
    try:
        client = genai.Client(api_key=api_keys[key_index])
        print(f"[*] Uploading PDF {pdf_path} using API key index {key_index}...")
        t0 = time.time()
        file_upload = client.files.upload(file=pdf_path)
        t_upload = time.time() - t0

        t1 = time.time()
        poll_count = 0
        while file_upload.state == "PROCESSING":
            poll_count += 1
            if poll_count % 3 == 0:
                print(f"    [⏱️ PDF Processing] Still processing on Gemini server ({time.time() - t1:.1f}s elapsed)...")
            time.sleep(2)
            file_upload = client.files.get(name=file_upload.name)
        t_process = time.time() - t1

        t2 = time.time()
        chat = client.chats.create(model=model)
        # Keep a strong reference to client on chat so httpx transport is not closed on GC.
        setattr(chat, "_client_ref", client)
        t_chat = time.time() - t2
        total_init = time.time() - t0

        print(
            f"[+] PDF ready in {total_init:.2f}s "
            f"(upload: {t_upload:.2f}s, server process: {t_process:.2f}s, chat session: {t_chat:.2f}s) "
            f"using model '{model}'."
        )
        return client, file_upload, chat
    except Exception as e:
        print(f"[!] Session initialization error: {e}")
        return None, None, None


def _get_candidate_models(
    chat: Any,
    initial_model: Optional[str] = None,
    fallback_models: Optional[List[str]] = None,
) -> List[str]:
    """Builds prioritized list of models to attempt for a chunk request.

    Args:
        chat: Active Gemini chat instance or client.
        initial_model: Optional explicit model override.
        fallback_models: Optional fallback model list (defaults to FALLBACK_MODELS).

    Returns:
        List of unique model identifiers starting with the active chat model.
    """
    active_m = initial_model or getattr(chat, "_model", None)
    models = [active_m] if active_m else []
    for candidate in (fallback_models if fallback_models is not None else FALLBACK_MODELS):
        if candidate not in models:
            models.append(candidate)
    return models


def _is_retryable_model_error(msg: str) -> bool:
    """Checks whether an error indicates model unavailability, high demand, or deprecation.

    Args:
        msg: Exception message string.

    Returns:
        True if the request should fallback to another model.
    """
    return any(marker in msg for marker in ("503", "504", "UNAVAILABLE", "404", "NOT_FOUND"))


def _send_gemini_request(
    chat: Any,
    file_upload: Any,
    prompt: str,
    model_name: str,
    with_zero_thinking: bool = True,
) -> Any:
    """Dispatches a single Gemini content generation call statelessly with thinking disabled.

    Args:
        chat: Active chat instance or mock.
        file_upload: Uploaded PDF file handle.
        prompt: Extraction prompt string.
        model_name: Model identifier to use.
        with_zero_thinking: Whether to pass thinking_budget=0.

    Returns:
        Gemini response object.
    """
    config_kwargs: Dict[str, Any] = {
        "response_mime_type": "application/json",
        "temperature": 0.0,
    }
    if with_zero_thinking and "lite" not in model_name.lower() and "pro" not in model_name.lower():
        config_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
    config = types.GenerateContentConfig(**config_kwargs)

    modules = getattr(chat, "_modules", None)
    if modules is not None and not isinstance(modules, MagicMock) and hasattr(modules, "generate_content"):
        return modules.generate_content(
            model=model_name,
            contents=[file_upload, prompt],
            config=config,
        )
    return chat.send_message(
        message=[file_upload, prompt],
        config=config,
    )


def _parse_json_response(text: str) -> Dict[str, Any]:
    """Cleans and parses raw JSON response text, always returning a dictionary.

    Args:
        text: Raw response string from Gemini.

    Returns:
        Parsed dictionary, or empty dictionary on failure.
    """
    try:
        raw = re.sub(r"^```json\s*|\s*```$", "", text.strip(), flags=re.MULTILINE)
        parsed = json.loads(repair_json(raw))
        if isinstance(parsed, dict):
            return parsed
        if isinstance(parsed, list) and parsed:
            if len(parsed) == 1 and isinstance(parsed[0], dict):
                first = parsed[0]
                if any(k in first for k in ("ps_no", "ps", "sl_no")) and "stations" not in first:
                    return {"stations": parsed}
                return first
            if all(isinstance(item, dict) for item in parsed):
                return {"stations": parsed}
        return {}
    except Exception:
        return {}


def is_data_valid(data: Optional[Dict[str, Any]]) -> bool:
    """Checks if the postal or summary data is actually present.

    Args:
        data: Postal or summary dictionary to inspect.

    Returns:
        True if valid data with numbers is present, False otherwise.
    """
    if not data or not isinstance(data, dict):
        return False
    if "v" not in data:
        return False

    v_data = data["v"]
    if not isinstance(v_data, dict):
        return False
    if any(val is not None for val in v_data.values()):
        return True

    for k in ["valid", "nota", "total", "total_votes_polled"]:
        if data.get(k) is not None:
            return True

    return False


def _has_completed_summary_and_postal(state: Dict[str, Any]) -> bool:
    """Checks whether postal, summary, and total_votes data are all validly present.

    Args:
        state: State dictionary holding postal_data, summary_data, and total_votes_data.

    Returns:
        True if postal, summary, and total_votes data are all valid, False otherwise.
    """
    return (
        is_data_valid(state.get("postal_data"))
        and is_data_valid(state.get("summary_data"))
        and is_data_valid(state.get("total_votes_data"))
    )


def extract_station_number(ps: Any) -> Optional[int]:
    """Extracts the base integer station number from a polling station value.

    Handles integers, numeric strings, and alphanumeric suffixes like '7 M',
    '7 AW', '7A', '104 (W)'.

    Args:
        ps: Polling station identifier (int, str, etc.).

    Returns:
        The extracted base station number as an int, or None if unparseable.
    """
    if ps is None:
        return None
    match = re.search(r"\d+", str(ps))
    if match:
        try:
            return int(match.group(0))
        except (ValueError, TypeError):
            return None
    return None


def station_sort_key(station: Dict[str, Any]) -> Tuple[int, int, str]:
    """Generates a sort key prioritizing 'sl_no' if present, else natural 'ps_no'/'ps' order.

    Args:
        station: Polling station dictionary with optional 'sl_no' and 'ps_no'/'ps' keys.

    Returns:
        Tuple of (tier, numeric_key, suffix_string).
    """
    sl_num = extract_station_number(station.get("sl_no")) if isinstance(station, dict) else None
    if sl_num is not None:
        return (0, sl_num, "")
    raw_val = station.get("ps_no") if station.get("ps_no") is not None else station.get("ps", "")
    ps_val = str(raw_val).strip()
    match = re.match(r"^(\d+)(.*)$", ps_val)
    if match:
        return (1, int(match.group(1)), match.group(2).strip())
    any_num = extract_station_number(ps_val)
    if any_num is not None:
        return (1, any_num, ps_val)
    return (1, 999999, ps_val)


def _station_already_exists(
    all_stations: List[Dict[str, Any]], new_sl: Optional[int], ps_key: str
) -> bool:
    """Returns True if a station with the same sl_no (when present) or ps_no/ps already exists.

    When ``new_sl`` is present, matching is done strictly by ``sl_no`` so that a
    misread ``ps_no`` on a distinct row does not silently drop the station.
    """
    for existing in all_stations:
        ex_sl = extract_station_number(existing.get("sl_no"))
        if new_sl is not None:
            if ex_sl == new_sl:
                return True
            continue
        ex_val = existing.get("ps_no") if existing.get("ps_no") is not None else existing.get("ps", "")
        if str(ex_val).strip() == ps_key:
            return True
    return False


def _next_incremental_sl_no(stations: List[Dict[str, Any]]) -> int:
    """Returns the next 1-based sequential sl_no after the highest existing sl_no."""
    existing_sls = [
        n
        for s in stations
        if isinstance(s, dict) and s.get("sl_no") is not None
        for n in (extract_station_number(s.get("sl_no")),)
        if n is not None
    ]
    return (max(existing_sls) + 1) if existing_sls else (len(stations) + 1)


def _update_stations(
    stations_data: List[Dict[str, Any]],
    all_stations: List[Dict[str, Any]],
    current_state: Dict[str, Any],
) -> int:
    """Updates the stations list from extracted chunk data.

    Args:
        stations_data: Stations extracted in current chunk.
        all_stations: Master list of unique stations.
        current_state: Dictionary holding postal_data and summary_data.

    Returns:
        Number of newly added polling stations.
    """
    new_found = 0
    chunk_has_sl = any(
        isinstance(st, dict) and extract_station_number(st.get("sl_no")) is not None
        for st in stations_data
    )
    for s in stations_data:
        if not isinstance(s, dict):
            continue
        raw_val = s.get("ps_no") if s.get("ps_no") is not None else s.get("ps")
        if raw_val is not None:
            s["ps_no"] = raw_val
            s["ps"] = raw_val
            ps_key = str(raw_val).strip()
            new_sl = extract_station_number(s.get("sl_no"))
            if not _station_already_exists(all_stations, new_sl, ps_key):
                if not chunk_has_sl and new_sl is None:
                    s["sl_no"] = _next_incremental_sl_no(all_stations)
                all_stations.append(s)
                new_found += 1
        elif "postal" in s or ("nota" in s and "rejected" in s):
            if is_data_valid(s):
                current_state["postal_data"] = s
        elif "party_votes" in s or "polling_station_summary" in s:
            if is_data_valid(s):
                current_state["summary_data"] = s
    return new_found


def _update_extracted_data(
    data: Dict[str, Any],
    all_stations: List[Dict[str, Any]],
    candidates_dict: Dict[str, Any],
    meta_dict: Dict[str, Any],
    current_state: Dict[str, Any],
) -> int:
    """Updates metadata, candidates, and stations from chunk data.

    Args:
        data: Parsed chunk JSON from Gemini.
        all_stations: Master list of polling stations.
        candidates_dict: Master candidates mapping.
        meta_dict: Master metadata dictionary.
        current_state: State dictionary holding postal/summary data.

    Returns:
        Number of new stations added in this chunk.
    """
    if not candidates_dict and "candidates" in data:
        candidates_dict.update(data["candidates"])
    if isinstance(data.get("meta"), dict):
        for k, v in data["meta"].items():
            if v is not None and (k not in meta_dict or meta_dict.get(k) is None):
                meta_dict[k] = v

    new_found = _update_stations(data.get("stations", []), all_stations, current_state)

    if "postal" in data and is_data_valid(data["postal"]):
        current_state["postal_data"] = data["postal"]
    if "polling_station_summary" in data and is_data_valid(data["polling_station_summary"]):
        current_state["summary_data"] = data["polling_station_summary"]
    if "total_votes" in data and is_data_valid(data["total_votes"]):
        current_state["total_votes_data"] = data["total_votes"]

    return new_found


def _calculate_chunk_size(candidates_count: Optional[int], candidates: Dict[str, Any]) -> int:
    """Calculates polling station chunk size based on candidate count.

    Args:
        candidates_count: Optional ground truth candidate count.
        candidates: Currently extracted candidate dictionary.

    Returns:
        Number of stations to extract in a single chunk (30, 50, or 75).
    """
    count = candidates_count if candidates_count is not None else len(candidates)
    if count > 30:
        return 30
    if count > 20:
        return 50
    return 75


def _determine_next_range(
    data: Dict[str, Any],
    start_ps: int,
    end_ps: int,
    candidates: Dict[str, Any],
    new_found: int,
    consecutive_empty: int,
    station_count: Optional[int] = None,
    candidates_count: Optional[int] = None,
) -> Tuple[Optional[int], Optional[int], int]:
    """Calculates the next polling station range to extract.

    Args:
        data: Extracted JSON data chunk from Gemini.
        start_ps: Current start station number.
        end_ps: Current end station number.
        candidates: Discovered candidates dictionary.
        new_found: Number of new stations found in current chunk.
        consecutive_empty: Count of consecutive empty extraction chunks.
        station_count: Optional total polling station count.
        candidates_count: Optional total candidate count.

    Returns:
        Tuple of (next_start_ps, next_end_ps, consecutive_empty_count).
    """
    if station_count is not None and end_ps >= station_count:
        return None, None, 0

    next_range = data.get("next_range")
    if isinstance(next_range, dict):
        raw_start = next_range.get("start")
        parsed_start = extract_station_number(raw_start)
        if parsed_start is not None and parsed_start > start_ps:
            ce = consecutive_empty + 1 if new_found == 0 else 0
            if ce >= 2:
                print("[!] Stopping: 2 consecutive empty ranges.")
                return None, None, ce
            n_start = parsed_start
            raw_end = next_range.get("end")
            parsed_end = extract_station_number(raw_end)
            chunk = _calculate_chunk_size(candidates_count, candidates)
            n_end = parsed_end if parsed_end is not None else (n_start + chunk - 1)
            if station_count is not None:
                if n_start > station_count:
                    return None, None, 0
                n_end = min(n_end, station_count)
            return n_start, n_end, ce

    if new_found > 0:
        ns = end_ps + 1
        if station_count is not None and ns > station_count:
            return None, None, 0
        chunk = _calculate_chunk_size(candidates_count, candidates)
        ne = ns + chunk - 1
        if station_count is not None:
            ne = min(ne, station_count)
        return ns, ne, 0

    return None, None, consecutive_empty


def _run_recovery_prompt(
    chat: Any,
    file_upload: Any,
    prompt: str,
    timings: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Sends a recovery prompt to Gemini with fallback model handling.

    Args:
        chat: Active Gemini chat session.
        file_upload: Uploaded file handle.
        prompt: Recovery prompt string.
        timings: Optional dictionary to record elapsed phase times.

    Returns:
        Parsed recovery JSON dictionary.
    """
    models_to_try = _get_candidate_models(chat)

    for idx, model_name in enumerate(models_to_try):
        if hasattr(chat, "_model"):
            chat._model = model_name
        try:
            t0 = time.time()
            try:
                response = _send_gemini_request(
                    chat, file_upload, prompt, model_name, with_zero_thinking=True
                )
            except Exception as e:
                if "thinking" in str(e).lower():
                    response = _send_gemini_request(
                        chat, file_upload, prompt, model_name, with_zero_thinking=False
                    )
                else:
                    raise
            dur = time.time() - t0
            if timings is not None:
                timings["api_time"] = timings.get("api_time", 0.0) + dur

            t_parse = time.time()
            data = _parse_json_response(response.text)
            if timings is not None:
                timings["parse_time"] = timings.get("parse_time", 0.0) + (time.time() - t_parse)
            return data
        except Exception as e:
            msg = str(e)
            if _is_retryable_model_error(msg) and idx + 1 < len(models_to_try):
                next_model = models_to_try[idx + 1]
                print(f"[!] Recovery: model '{model_name}' unavailable ({msg[:50]}...). Falling back to '{next_model}'...")
                time.sleep(1)
                continue
            print(f"[!] Recovery error: {e}")
            return {}

    return {}


def _perform_dedicated_recovery(
    chat: Any,
    file_upload: Any,
    state: Dict[str, Any],
    candidates: Dict[str, Any],
    max_retries: int,
    candidates_count: Optional[int] = None,
    timings: Optional[Dict[str, Any]] = None,
) -> None:
    """Attempts to recover missing postal/summary data from the end of the PDF.

    Args:
        chat: The active Gemini chat session.
        file_upload: The uploaded file reference.
        state: State dictionary containing 'postal_data' and 'summary_data'.
        candidates: Candidate mapping dictionary.
        max_retries: Maximum number of recovery attempts.
        candidates_count: Optional expected number of candidates.
        timings: Optional timing metrics dictionary.
    """
    print("[*] Missing data recovery...")
    cand_str = "\n".join([f"{k}: {v}" for k, v in candidates.items()])
    expected_clause = ""
    if candidates_count:
        expected_clause = f"\nNote: There are exactly {candidates_count} candidates in this constituency."

    for _ in range(max_retries):
        has_p = is_data_valid(state.get("postal_data"))
        has_s = is_data_valid(state.get("summary_data"))
        has_t = is_data_valid(state.get("total_votes_data"))

        prompt = f"""Go to the end of the Form-20 PDF and extract these three exact summary rows from the table:{expected_clause}
1. `polling_station_summary`: From the row labeled "Total No. of Votes recorded at Polling Stations" (EVM-only station totals).
2. `postal`: From the row labeled "No. of votes Recorded on Postal Ballot Papers".
3. `total_votes`: From the row labeled "Total Votes Polled" (grand total of polling stations + postal).

Candidate ID mapping:
{cand_str}

Return EXACTLY this JSON structure:
{{
  "polling_station_summary": {{
    "v": {{ "1": <votes>, "2": <votes>, ... }},
    "valid": <total_valid>,
    "rej": <rejected>,
    "nota": <nota>,
    "total": <grand_total>,
    "tendered": <tendered>
  }},
  "postal": {{
    "v": {{ "1": <votes>, "2": <votes>, ... }},
    "nota": <nota>,
    "rejected": <rejected>,
    "valid": <total_valid>,
    "total": <grand_total>
  }},
  "total_votes": {{
    "v": {{ "1": <votes>, "2": <votes>, ... }},
    "valid": <total_valid>,
    "rejected": <rejected>,
    "nota": <nota>,
    "total": <grand_total>,
    "tendered": <tendered>
  }}
}}
"""
        data = _run_recovery_prompt(chat, file_upload, prompt, timings=timings)
        if not isinstance(data, dict):
            time.sleep(2)
            continue
        if not has_p:
            cand_data = data.get("postal")
            if is_data_valid(cand_data):
                state["postal_data"] = cand_data
        if not has_s:
            cand_data = data.get("polling_station_summary")
            if is_data_valid(cand_data):
                state["summary_data"] = cand_data
        if not has_t:
            cand_data = data.get("total_votes")
            if is_data_valid(cand_data):
                state["total_votes_data"] = cand_data

        if _has_completed_summary_and_postal(state):
            print("[+] Recovery successful with correct pattern.")
            break
        time.sleep(2)


def _ensure_summary_and_postal_recovery(
    chat: Any,
    file_upload: Any,
    state: Dict[str, Any],
    candidates: Dict[str, Any],
    candidates_count: Optional[int] = None,
    timings: Optional[Dict[str, Any]] = None,
    keys: Optional[List[str]] = None,
    key_index: int = 0,
    pdf_path: Optional[str] = None,
    model: str = DEFAULT_MODEL,
) -> Tuple[Any, Any, int]:
    """Verifies postal/summary presence and performs dedicated recovery if missing.

    If postal or polling_station_summary is missing and no active chat session exists
    (for example when resuming a file where all stations are already extracted),
    initializes a Gemini session to recover them from the PDF.

    Args:
        chat: Active chat session or None.
        file_upload: Uploaded PDF file handle or None.
        state: State dictionary.
        candidates: Discovered candidates dictionary.
        candidates_count: Optional expected candidates count.
        timings: Optional timing metrics dictionary.
        keys: Optional Gemini API keys for lazy session initialization.
        key_index: Current API key index.
        pdf_path: Optional local PDF path for lazy session initialization.
        model: Gemini model identifier.

    Returns:
        Tuple of (chat, file_upload, key_index).
    """
    if _has_completed_summary_and_postal(state):
        print("[+] Postal, polling_station_summary, and total_votes verified.")
        return chat, file_upload, key_index

    if (not chat or not file_upload) and keys and pdf_path:
        _, file_upload, chat = _init_gemini_chat(keys, key_index, pdf_path, model=model)

    if not chat or not file_upload:
        return chat, file_upload, key_index

    _perform_dedicated_recovery(
        chat,
        file_upload,
        state,
        candidates,
        3,
        candidates_count=candidates_count,
        timings=timings,
    )
    if not _has_completed_summary_and_postal(state):
        has_p = is_data_valid(state.get("postal_data"))
        has_s = is_data_valid(state.get("summary_data"))
        has_t = is_data_valid(state.get("total_votes_data"))
        print(
            f"[!] Warning: postal, polling_station_summary, or total_votes still missing after recovery "
            f"(postal={has_p}, summary={has_s}, total_votes={has_t})."
        )
    return chat, file_upload, key_index


def _detect_counts_from_pdf(
    chat: Any,
    file_upload: Any,
    keys: List[str],
    key_index: int,
    pdf_path: str,
    model: str = DEFAULT_MODEL,
    timings: Optional[Dict[str, Any]] = None,
) -> Tuple[Optional[int], Optional[int], Any, Any, int]:
    """Extracts only candidate_count and station_count (max Sl. No.) from the Form-20 PDF.

    Args:
        chat: Active Gemini chat session or None.
        file_upload: Uploaded PDF file handle or None.
        keys: Available Gemini API keys.
        key_index: Current API key index.
        pdf_path: Path to the local Form-20 PDF.
        model: Gemini model identifier.
        timings: Optional timing metrics dictionary.

    Returns:
        Tuple of (candidates_count, station_count, chat, file_upload, key_index).
    """
    if not chat or not file_upload:
        _, file_upload, chat = _init_gemini_chat(keys, key_index, pdf_path, model=model)
        if not chat:
            return None, None, None, None, key_index

    prompt = (
        "Inspect the uploaded Indian Election Form-20 PDF and extract ONLY two counts:\n"
        "1. `candidates_count`: The exact number of contesting candidates listed in the table header "
        "(do NOT include Sl. No., Polling Station No., Total Valid Votes, Rejected Votes, NOTA, or Total).\n"
        "2. `station_count`: The total number of polling station rows in the constituency, i.e., the final "
        "`Sl. No.` (serial number) on the last polling station row just before the 'Total No. of Votes recorded at Polling Stations' "
        "or 'Postal' summary rows. Note: Because some stations are split (e.g. 1, 1A, 1B or 7 M, 7 A(W)), use the final `Sl. No.`, NOT `Polling Station No.`.\n\n"
        "Return ONLY valid JSON in this exact format:\n"
        '{"candidates_count": <int>, "station_count": <int>}'
    )
    print("[*] Detecting candidate count and station count (Sl. No.) from PDF...")
    data, key_exhausted = _try_extract_chunk(
        chat, file_upload, prompt, keys, key_index, timings=timings
    )
    if key_exhausted:
        key_index, _, file_upload, chat = _handle_exhausted_key(
            keys, key_index, pdf_path, model=model
        )
        if chat:
            data, _ = _try_extract_chunk(
                chat, file_upload, prompt, keys, key_index, timings=timings
            )

    if not isinstance(data, dict):
        return None, None, chat, file_upload, key_index

    c_count = extract_station_number(data.get("candidates_count"))
    s_count = extract_station_number(data.get("station_count"))
    return c_count, s_count, chat, file_upload, key_index


def _prompt_int_override(label: str, current: Optional[int]) -> Optional[int]:
    """Prompts user to enter a positive integer override or keep the current value."""
    while True:
        raw = input(f"    Enter correct {label} (press Enter to keep {current}): ").strip()
        if raw == "":
            return current
        if raw.isdigit() and int(raw) > 0:
            return int(raw)
        print("    [!] Please enter a valid positive integer.")


def confirm_counts_with_user(
    candidates_count: Optional[int],
    station_count: Optional[int],
    auto_confirm: bool = False,
) -> Tuple[Optional[int], Optional[int]]:
    """Displays detected candidate and station counts and lets the user confirm or override them.

    Args:
        candidates_count: Detected or provided candidate count.
        station_count: Detected or provided station count (Sl. No.).
        auto_confirm: If True, skips interactive prompt and accepts detected counts.

    Returns:
        Tuple of confirmed (candidates_count, station_count).
    """
    print("\n[*] Detected constituency counts:")
    print(f"    - Candidate count         : {candidates_count}")
    print(f"    - Station count (Sl. No.) : {station_count}")

    if auto_confirm:
        return candidates_count, station_count

    answer = input("Are these counts correct? [Y/n]: ").strip().lower()
    if answer in ("", "y", "yes"):
        return candidates_count, station_count

    candidates_count = _prompt_int_override("candidate count", candidates_count)
    station_count = _prompt_int_override("station count (Sl. No.)", station_count)
    print(f"[+] Using confirmed counts: candidates={candidates_count}, stations={station_count}\n")
    return candidates_count, station_count


def _print_alert_banner(title: str, detail: str = "") -> None:
    """Prints a high-visibility colored banner for critical warnings/errors."""
    red_bold = "\033[1;91m"
    yellow_bold = "\033[1;93m"
    reset = "\033[0m"
    border = "=" * 62
    print(f"\n{red_bold}{border}")
    print(f"  [ALERT] {title}")
    if detail:
        print(f"  {yellow_bold}{detail}{red_bold}")
    print(f"{border}{reset}\n")


def _try_extract_chunk(
    chat: Any,
    file_upload: Any,
    prompt: str,
    api_keys: List[str],
    key_index: int,
    timings: Optional[Dict[str, Any]] = None,
    fallback_models: Optional[List[str]] = None,
) -> Tuple[Optional[Dict[str, Any]], bool]:
    """Attempts a single Gemini extraction chunk with model fallbacks and error handling.

    Args:
        chat: Active chat session.
        file_upload: Uploaded PDF file handle.
        prompt: Chunk extraction prompt.
        api_keys: List of configured API keys.
        key_index: Current key index.
        timings: Optional dictionary to record elapsed phase times.
        fallback_models: Optional fallback model list override.

    Returns:
        Tuple of (parsed_json_dict, is_key_exhausted).
    """
    models_to_try = _get_candidate_models(chat, fallback_models=fallback_models)
    saw_429 = False

    for idx, model_name in enumerate(models_to_try):
        if hasattr(chat, "_model"):
            chat._model = model_name
        try:
            t_api_start = time.time()
            try:
                response = _send_gemini_request(
                    chat, file_upload, prompt, model_name, with_zero_thinking=True
                )
            except Exception as e:
                if "thinking" in str(e).lower():
                    response = _send_gemini_request(
                        chat, file_upload, prompt, model_name, with_zero_thinking=False
                    )
                else:
                    raise

            api_dur = time.time() - t_api_start
            if timings is not None:
                timings["api_time"] = timings.get("api_time", 0.0) + api_dur
                timings["model_name"] = model_name

            t_parse_start = time.time()
            data = _parse_json_response(response.text)
            parse_dur = time.time() - t_parse_start
            if timings is not None:
                timings["parse_time"] = timings.get("parse_time", 0.0) + parse_dur

            return data, False
        except Exception as exc:
            msg = str(exc)
            if "RESOURCE_EXHAUSTED" in msg or "429" in msg:
                saw_429 = True
                if idx + 1 < len(models_to_try):
                    next_model = models_to_try[idx + 1]
                    print(f"[!] Model '{model_name}' quota exhausted (429). Falling back to '{next_model}'...")
                    time.sleep(1)
                    continue
                _print_alert_banner(
                    f"API KEY {key_index} EXHAUSTED (429 / RESOURCE_EXHAUSTED)",
                    "All fallback models hit quota limits. Rotating to next key or stopping...",
                )
                return None, True
            if _is_retryable_model_error(msg) and idx + 1 < len(models_to_try):
                next_model = models_to_try[idx + 1]
                print(f"[!] Model '{model_name}' unavailable ({msg[:50]}...). Falling back to '{next_model}'...")
                time.sleep(1)
                continue
            print(f"[!] Error: {exc}")
            return None, saw_429

    if saw_429:
        _print_alert_banner(
            f"API KEY {key_index} EXHAUSTED (429 / RESOURCE_EXHAUSTED)",
            "All fallback models failed/exhausted. Rotating to next key or stopping...",
        )
        return None, True
    return None, False


def _build_constituency_constraints(
    candidates_count: Optional[int], station_count: Optional[int]
) -> str:
    """Builds ground truth constraint text to guide the extraction agent.

    Args:
        candidates_count: Optional expected candidate count.
        station_count: Optional expected polling station count.

    Returns:
        Formatted constraint instructions for the prompt.
    """
    lines = []
    if candidates_count is not None:
        lines.append(
            f"* TOTAL CANDIDATES IN CONSTITUENCY: EXACTLY {candidates_count} candidates.\n"
            f"  - The 'candidates' mapping MUST contain keys '1' through '{candidates_count}'.\n"
            f"  - Each station's 'v' map MUST contain vote counts for candidates '1' through '{candidates_count}'.\n"
            f"  - Candidate columns terminate at candidate {candidates_count}. Subsequent columns (Total Valid Votes, NOTA, Rejected, Total) MUST NOT be treated as candidates."
        )
    else:
        lines.append(
            "* TOTAL CANDIDATES IN CONSTITUENCY: Not specified. Identify all contesting candidate columns from the Form-20 header (Candidate 1 to Candidate N)."
        )

    if station_count is not None:
        lines.append(
            f"* TOTAL POLLING STATION ROWS IN CONSTITUENCY: EXACTLY {station_count} rows (Sl. No. 1 to {station_count}).\n"
            f"  - The requested START_PS to END_PS range refers to the sequential row / 'Sl. No.' range (1 to {station_count}).\n"
            f"  - Because some polling stations are split into auxiliary booths (e.g., 1, 1A, 1B or 7 M, 7 A(W)), the 'Polling Station No.' (ps_no) may be lower than {station_count}, while 'sl_no' goes from 1 to {station_count}.\n"
            f"  - Note: Decide column mapping dynamically by inspecting the column headers. Always extract 'sl_no' from the 'Sl. No.' column and 'ps_no' from the 'Polling Station No.' column."
        )
    else:
        lines.append(
            "* TOTAL POLLING STATIONS IN CONSTITUENCY: Not specified. Extract all sequential polling stations until the final row listed in the Form-20.\n"
            "  - Note: Decide column mapping dynamically by inspecting the column headers. Station numbers come strictly from the column headed by 'Polling Station No.', NEVER from 'Sl. No.'. In meta, total_stations should reflect the total polling station rows (or max Sl. No.)."
        )

    return "\n".join(lines)


def _format_extraction_prompt(
    template: str,
    start: int,
    end: int,
    candidates_count: Optional[int] = None,
    station_count: Optional[int] = None,
) -> str:
    """Formats the extraction prompt with range, counts, and constraints.

    Args:
        template: The raw prompt template string.
        start: Starting polling station number.
        end: Ending polling station number.
        candidates_count: Optional ground truth candidate count.
        station_count: Optional ground truth station count.

    Returns:
        The fully formatted prompt string.
    """
    constraints_text = _build_constituency_constraints(candidates_count, station_count)

    cand_str = str(candidates_count) if candidates_count is not None else "Not specified"
    st_str = str(station_count) if station_count is not None else "Not specified"
    cand_json = str(candidates_count) if candidates_count is not None else "null"
    st_json = str(station_count) if station_count is not None else "null"

    ctx = {
        "START_PS": start,
        "END_PS": end,
        "start_ps": start,
        "end_ps": end,
        "CANDIDATES_COUNT": cand_str,
        "candidates_count": cand_str,
        "STATION_COUNT": st_str,
        "station_count": st_str,
        "CANDIDATES_COUNT_JSON": cand_json,
        "TOTAL_STATIONS_JSON": st_json,
        "CONSTITUENCY_CONSTRAINTS": constraints_text,
    }

    prompt = template
    for key, val in ctx.items():
        prompt = prompt.replace(f"{{{{{key}}}}}", str(val))

    eval_ctx = {
        "START_PS": start,
        "END_PS": end,
        "start_ps": start,
        "end_ps": end,
        "station_count": station_count,
        "candidates_count": candidates_count,
    }
    prompt = re.sub(r"\{\{(.*?)\}\}", lambda m: str(eval(m.group(1), {}, eval_ctx)), prompt)
    return prompt


def _compute_resume_start(all_st: List[Dict[str, Any]]) -> Optional[int]:
    """Determines the next sl_no (or station number) to resume extraction from.

    Prioritizes 'sl_no' because --station-count and chunk ranges track sequential
    booth rows (sl_no), whereas 'ps_no' can be lower due to split stations (1, 1A, 1B).
    Falls back to 'ps_no' / 'ps' when 'sl_no' is absent.

    Args:
        all_st: List of already extracted station dictionaries.

    Returns:
        The next 1-based index to resume from, or None if no valid numbers exist.
    """
    sl_nums = [
        extract_station_number(s.get("sl_no"))
        for s in all_st
        if isinstance(s, dict) and s.get("sl_no") is not None
    ]
    valid_sl = [n for n in sl_nums if n is not None]
    if valid_sl:
        return max(valid_sl) + 1

    ps_nums = [
        extract_station_number(s.get("ps_no") if s.get("ps_no") is not None else s.get("ps"))
        for s in all_st
        if isinstance(s, dict) and ("ps_no" in s or "ps" in s)
    ]
    valid_ps = [n for n in ps_nums if n is not None]
    if valid_ps:
        return max(valid_ps) + 1
    return None


def _load_resumed_state(
    out_path: str,
    ac_id: Union[int, str],
    candidates_count: Optional[int] = None,
    station_count: Optional[int] = None,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any], Dict[str, Any], Dict[str, Any], int, int]:
    """Loads existing extraction state if available to resume progress.

    Args:
        out_path: Path to the output JSON file.
        ac_id: Assembly constituency ID.
        candidates_count: Optional expected candidate count.
        station_count: Optional expected station count.

    Returns:
        Tuple of (all_stations, candidates, meta, state, start_ps, end_ps).
    """
    all_st: List[Dict[str, Any]] = []
    cand: Dict[str, Any] = {}
    meta: Dict[str, Any] = {}
    state: Dict[str, Any] = {"postal_data": None, "summary_data": None, "total_votes_data": None}
    start = 1
    chunk = _calculate_chunk_size(candidates_count, cand)
    end = start + chunk - 1
    if station_count is not None:
        end = min(end, station_count)

    if os.path.exists(out_path):
        print(f"[*] Found existing data for AC {ac_id}. Resuming...")
        try:
            with open(out_path, "r", encoding="utf-8") as f:
                existing = json.load(f)
                all_st = existing.get("stations", [])
                cand = existing.get("candidates", {})
                meta = existing.get("meta", {})
                state["postal_data"] = existing.get("postal")
                state["summary_data"] = existing.get("polling_station_summary")
                state["total_votes_data"] = existing.get("total_votes")
                if all_st:
                    next_start = _compute_resume_start(all_st)
                    if next_start is not None:
                        start = next_start
                        chunk = _calculate_chunk_size(candidates_count, cand)
                        end = start + chunk - 1
                        if station_count is not None:
                            end = min(end, station_count)
                        if station_count is not None and start > station_count:
                            print(f"[*] All {station_count} stations already extracted.")
                        else:
                            print(f"[*] Resuming from station {start}...")
        except Exception as e:
            print(f"[!] Resume error: {e}")

    return all_st, cand, meta, state, start, end


def get_expected_candidate_count(
    candidates_count: Optional[int], candidates: Dict[str, Any]
) -> int:
    """Determines expected candidate count from argument or candidates dictionary.

    Args:
        candidates_count: Optional explicit candidate count.
        candidates: Extracted candidates dictionary.

    Returns:
        Expected number of candidates as an integer (0 if unknown).
    """
    if candidates_count is not None and candidates_count > 0:
        return candidates_count
    return len(candidates)


def is_station_candidate_count_valid(
    station: Dict[str, Any],
    expected_candidates: int,
    candidates: Optional[Dict[str, Any]] = None,
) -> bool:
    """Checks if a polling station has the expected candidate vote count.

    Args:
        station: Polling station data dictionary.
        expected_candidates: Expected number of candidates.
        candidates: Optional dictionary of candidates for checking keys.

    Returns:
        True if the station's vote mapping has exactly expected_candidates, False otherwise.
    """
    if expected_candidates <= 0:
        return True
    if not isinstance(station, dict):
        return False
    votes = station.get("v")
    if not isinstance(votes, dict):
        return False
    if len(votes) != expected_candidates:
        return False
    if candidates and len(candidates) == expected_candidates:
        return all(k in votes for k in candidates.keys())
    return True


def find_mismatched_candidate_stations(
    stations: List[Dict[str, Any]],
    expected_candidates: int,
    candidates: Optional[Dict[str, Any]] = None,
) -> List[int]:
    """Finds station row/station numbers where candidate vote count does not match expected count.

    Prioritizes 'sl_no' when available (matching chunk extraction ranges), falling back to 'ps_no'/'ps'.

    Args:
        stations: List of extracted polling stations.
        expected_candidates: Expected candidate count.
        candidates: Optional dictionary of candidates for key validation.

    Returns:
        Sorted list of polling station row/station numbers that failed verification.
    """
    if expected_candidates <= 0:
        return []
    mismatched: List[int] = []
    for s in stations:
        if isinstance(s, dict) and ("sl_no" in s or "ps_no" in s or "ps" in s):
            if not is_station_candidate_count_valid(s, expected_candidates, candidates):
                raw_val = (
                    s.get("sl_no")
                    if s.get("sl_no") is not None
                    else (s.get("ps_no") if s.get("ps_no") is not None else s.get("ps"))
                )
                num = extract_station_number(raw_val)
                if num is not None:
                    mismatched.append(num)
    return sorted(list(set(mismatched)))


def group_station_numbers_into_ranges(
    station_numbers: List[int], max_chunk_size: int = 30, max_gap: int = 1
) -> List[Tuple[int, int]]:
    """Groups a sorted list of station numbers into (start, end) ranges.

    Args:
        station_numbers: List of polling station numbers.
        max_chunk_size: Maximum span for a single extraction range.
        max_gap: Maximum allowed gap between consecutive numbers in the same range.

    Returns:
        List of (start_station, end_station) tuples.
    """
    if not station_numbers:
        return []
    sorted_ps = sorted(list(set(station_numbers)))
    ranges: List[Tuple[int, int]] = []
    r_start = sorted_ps[0]
    r_end = sorted_ps[0]

    for ps in sorted_ps[1:]:
        if (ps - r_end) <= max_gap and (ps - r_start + 1) <= max_chunk_size:
            r_end = ps
        else:
            ranges.append((r_start, r_end))
            r_start = ps
            r_end = ps
    ranges.append((r_start, r_end))
    return ranges


def _format_rerun_prompt(
    prompt_template: str,
    start: int,
    end: int,
    candidates_count: int,
    station_count: Optional[int],
    candidates: Dict[str, Any],
    diagnostic_notes: Optional[str] = None,
) -> str:
    """Formats targeted rerun prompt with candidate mapping and precision instructions.

    Args:
        prompt_template: Base extraction prompt template.
        start: Starting polling station number.
        end: Ending polling station number.
        candidates_count: Expected candidate count.
        station_count: Optional expected station count.
        candidates: Currently known candidate dictionary.
        diagnostic_notes: Optional verification failure details for this range.

    Returns:
        Formatted prompt string tailored for rerun verification.
    """
    base_prompt = _format_extraction_prompt(
        prompt_template, start, end, candidates_count, station_count
    )
    cand_lines = [
        f"  {k}: {v}"
        for k, v in sorted(
            candidates.items(),
            key=lambda x: int(x[0]) if str(x[0]).isdigit() else 999,
        )
    ]
    cand_str = "\n".join(cand_lines)
    mapping_section = f"\nCandidate ID mapping:\n{cand_str}" if cand_str else ""
    diag_section = f"\nDetected discrepancies to fix:\n{diagnostic_notes}" if diagnostic_notes else ""

    rerun_instruction = (
        f"\n\n---"
        f"\n## CRITICAL RERUN INSTRUCTION"
        f"\nRows with 'Sl. No.' (sl_no) from {start} to {end} had missing, inconsistent, or mismatched data."
        f"\nIMPORTANT: {start} to {end} is the 'Sl. No.' (sequential row number) range, NOT 'Polling Station No.' (ps_no)!"
        f"\nExtract EVERY row whose 'Sl. No.' is between {start} and {end} (inclusive), carefully preserving 'Polling Station No.' including suffixes (e.g. 148A, 152 M, 152A(W))."
        f"\nVerify each row's candidate votes sum to 'valid'/'total' and extract ALL {candidates_count} candidates (keys '1' to '{candidates_count}') in 'v'."
        f"{diag_section}"
        f"{mapping_section}"
    )
    return base_prompt + rerun_instruction


def _handle_exhausted_key(
    keys: List[str],
    key_idx: int,
    pdf_path: str,
    model: str = DEFAULT_MODEL,
) -> Tuple[int, Optional[Any], Optional[Any], Optional[Any]]:
    """Rotates to next API key when current key is exhausted.

    Args:
        keys: Available API keys.
        key_idx: Current key index.
        pdf_path: Local PDF path.
        model: Gemini model identifier.

    Returns:
        Tuple of (next_key_idx, client, file_upload, chat).
    """
    next_idx = key_idx + 1
    if next_idx >= len(keys):
        _print_alert_banner(
            "ALL API KEYS EXHAUSTED — STOPPING",
            "Saving current progress. Update GOOGLE_GEMINI_API_KEY or wait for quota reset.",
        )
        return next_idx, None, None, None
    client, file_upload, chat = _init_gemini_chat(keys, next_idx, pdf_path, model=model)
    return next_idx, client, file_upload, chat


def _extract_rerun_range(
    chat: Any,
    file_upload: Any,
    keys: List[str],
    key_index: int,
    pdf_path: str,
    prompt: str,
    model: str = DEFAULT_MODEL,
    timings: Optional[Dict[str, Any]] = None,
) -> Tuple[Optional[Dict[str, Any]], Any, Any, int]:
    """Sends a rerun prompt to Gemini, handling key exhaustion if needed.

    Args:
        chat: Active Gemini chat session.
        file_upload: Uploaded PDF file handle.
        keys: List of available API keys.
        key_index: Current API key index.
        pdf_path: Path to local PDF.
        prompt: Rerun prompt string.
        model: Gemini model identifier.
        timings: Optional performance metrics dictionary.

    Returns:
        Tuple of (parsed_data, chat, file_upload, key_index).
    """
    current_chat = chat
    current_file_up = file_upload
    current_ki = key_index

    while current_ki < len(keys):
        if not current_chat:
            _, current_file_up, current_chat = _init_gemini_chat(
                keys, current_ki, pdf_path, model=model
            )
            if not current_chat:
                return None, None, None, current_ki

        data, key_exhausted = _try_extract_chunk(
            current_chat,
            current_file_up,
            prompt,
            keys,
            current_ki,
            timings=timings,
            fallback_models=RERUN_FALLBACK_MODELS,
        )
        if key_exhausted:
            current_ki, _, current_file_up, current_chat = _handle_exhausted_key(
                keys, current_ki, pdf_path, model=model
            )
            continue
        return data, current_chat, current_file_up, current_ki

    return None, current_chat, current_file_up, current_ki


def _merge_new_candidates(candidates: Dict[str, Any], new_candidates: Any) -> None:
    """Merges newly discovered candidate mappings into master candidates dictionary.

    Args:
        candidates: Master candidates mapping.
        new_candidates: Dictionary of candidates to merge.
    """
    if isinstance(new_candidates, dict):
        for k, v in new_candidates.items():
            if k not in candidates and v:
                candidates[k] = v


def _replace_or_append_station(
    all_stations: List[Dict[str, Any]], new_station: Dict[str, Any]
) -> None:
    """Replaces an existing station by 'sl_no' (if present) or 'ps_no'/'ps', or appends it.

    Args:
        all_stations: Master list of stations.
        new_station: Extracted station dictionary.
    """
    raw_val = new_station.get("ps_no") if new_station.get("ps_no") is not None else new_station.get("ps")
    if raw_val is not None:
        new_station["ps_no"] = raw_val
        new_station["ps"] = raw_val

    new_sl = extract_station_number(new_station.get("sl_no"))
    if new_sl is not None:
        for idx, existing in enumerate(all_stations):
            if extract_station_number(existing.get("sl_no")) == new_sl:
                all_stations[idx] = new_station
                return
        all_stations.append(new_station)
        return

    ps_str = str(raw_val if raw_val is not None else "").strip()
    for idx, existing in enumerate(all_stations):
        ex_val = existing.get("ps_no") if existing.get("ps_no") is not None else existing.get("ps")
        if str(ex_val if ex_val is not None else "").strip() == ps_str:
            if existing.get("sl_no") is not None:
                new_station["sl_no"] = existing["sl_no"]
            all_stations[idx] = new_station
            return
    new_station["sl_no"] = _next_incremental_sl_no(all_stations)
    all_stations.append(new_station)


def _apply_rerun_chunk_results(
    data: Optional[Dict[str, Any]],
    all_stations: List[Dict[str, Any]],
    candidates: Dict[str, Any],
    expected_candidates: int,
) -> int:
    """Updates master stations list with re-extracted valid stations.

    Args:
        data: Parsed JSON data returned from Gemini rerun.
        all_stations: Master polling station list.
        candidates: Master candidates dictionary.
        expected_candidates: Expected number of candidates per station.

    Returns:
        Count of stations successfully updated/corrected.
    """
    if not data or not isinstance(data, dict):
        return 0

    _merge_new_candidates(candidates, data.get("candidates"))

    extracted_stations = data.get("stations", [])
    if not isinstance(extracted_stations, list):
        return 0

    corrected_count = 0
    for s in extracted_stations:
        if is_station_candidate_count_valid(s, expected_candidates, candidates):
            if s.get("ps_no") is not None or s.get("ps") is not None:
                _replace_or_append_station(all_stations, s)
                corrected_count += 1

    if corrected_count == 0:
        if not extracted_stations:
            print("[!] Rerun returned 0 stations in JSON response.")
        else:
            print(
                f"[!] Rerun returned {len(extracted_stations)} station(s), "
                f"but 0 passed candidate count validation (expected {expected_candidates})."
            )

    return corrected_count


def _get_rerun_model(base_model: str, attempt: int, has_ocr_errors: bool) -> str:
    """Selects an escalated Gemini model for targeted verification reruns.

    Args:
        base_model: Initial model configured for extraction.
        attempt: 1-based verification attempt number.
        has_ocr_errors: True when row math or sequence/duplicate-ps errors exist.

    Returns:
        Model identifier to use for the rerun attempt.
    """
    if "pro" in base_model.lower():
        return base_model
    if (attempt >= 1 and has_ocr_errors) or attempt >= 2:
        if "lite" in base_model.lower() or "light" in base_model.lower():
            return "gemini-3.8-flash"
    return base_model


def _index_ps_by_sl(all_stations: Optional[List[Dict[str, Any]]]) -> Dict[int, str]:
    """Maps sl_no integer to its extracted ps_no string."""
    mapping: Dict[int, str] = {}
    for s in all_stations or []:
        if not isinstance(s, dict):
            continue
        sl = extract_station_number(s.get("sl_no"))
        raw_ps = s.get("ps_no") if s.get("ps_no") is not None else s.get("ps")
        if sl is not None and raw_ps is not None:
            mapping[sl] = str(raw_ps).strip()
    return mapping


def _format_seq_anomaly_note(
    anom: Dict[str, Any],
    r_start: int,
    r_end: int,
    ps_by_sl: Dict[int, str],
) -> Optional[str]:
    """Formats a single sequence/duplicate-ps anomaly into a neighbor-anchored hint."""
    atype = anom.get("type")
    if atype == "ps_jump":
        c_sl, p_sl = anom.get("curr_sl"), anom.get("prev_sl")
        if (c_sl is not None and r_start <= c_sl <= r_end) or (p_sl is not None and r_start <= p_sl <= r_end):
            return (
                f"- Sequence jump: sl_no {p_sl} has ps_no='{anom.get('prev_ps')}', "
                f"next sl_no {c_sl} was read as ps_no='{anom.get('curr_ps')}'. "
                f"Re-read both Polling Station No. values carefully."
            )
    elif atype == "sl_lt_ps":
        sl = anom.get("sl_no")
        if sl is not None and r_start <= sl <= r_end:
            return f"- sl_no {sl} had ps_no='{anom.get('ps_no')}' (ps_no > sl_no is invalid)."
    elif atype == "duplicate_ps":
        sl_nos = [s for s in anom.get("sl_nos", []) if r_start <= s <= r_end]
        if sl_nos:
            sl = sl_nos[0]
            prev_ps = ps_by_sl.get(sl - 1, "?")
            next_ps = ps_by_sl.get(sl + 1, "?")
            return (
                f"- Duplicate ps_no='{anom.get('ps_no')}' at sl_no {sl_nos} "
                f"(sl_no {sl - 1} is ps_no='{prev_ps}', sl_no {sl + 1} is ps_no='{next_ps}'): "
                f"re-read sl_no {sl} carefully for its exact Polling Station No. and suffix (A, M, A(W))."
            )
    return None


def _build_range_diagnostics(
    r_start: int,
    r_end: int,
    row_errors: List[Dict[str, Any]],
    seq_anomalies: List[Dict[str, Any]],
    all_stations: Optional[List[Dict[str, Any]]] = None,
) -> Optional[str]:
    """Builds range-specific diagnostic hints with neighbor ps_no anchors."""
    notes: List[str] = []
    ps_by_sl = _index_ps_by_sl(all_stations)
    if (r_start - 1) in ps_by_sl or (r_end + 1) in ps_by_sl:
        notes.append(
            f"- Boundary anchors: sl_no {r_start - 1} has ps_no='{ps_by_sl.get(r_start - 1, '?')}', "
            f"sl_no {r_end + 1} has ps_no='{ps_by_sl.get(r_end + 1, '?')}'."
        )

    for err in row_errors:
        sl = extract_station_number(err.get("sl_no"))
        if sl is not None and r_start <= sl <= r_end:
            notes.append(
                f"- sl_no {sl} (ps_no={err.get('ps_no')}): candidate votes summed to "
                f"{err.get('v_sum')}, expected valid={err.get('expected_valid')} "
                f"(got {err.get('actual_valid')}), expected total={err.get('expected_total')} "
                f"(got {err.get('actual_total')})."
            )

    for anom in seq_anomalies:
        note = _format_seq_anomaly_note(anom, r_start, r_end, ps_by_sl)
        if note:
            notes.append(note)

    return "\n".join(notes[:12]) if notes else None


def _station_error_score(
    stations: List[Dict[str, Any]],
    expected_candidates: int,
    candidates: Dict[str, Any],
    station_count: Optional[int],
) -> int:
    """Computes weighted verification error score for rollback comparisons."""
    cand_bad = len(find_mismatched_candidate_stations(stations, expected_candidates, candidates))
    missing = len(_find_missing_sl_nos(stations, station_count)) if station_count else 0
    _, row_errors = find_row_math_mismatches(stations)
    _, seq_anomalies = find_sequence_anomalies(stations)
    return cand_bad * 5 + missing * 3 + len(row_errors) + len(seq_anomalies) * 2


def _rerun_mismatched_ranges(
    mismatched_ps: List[int],
    chat: Any,
    file_upload: Any,
    keys: List[str],
    key_index: int,
    pdf_path: str,
    prompt_template: str,
    all_stations: List[Dict[str, Any]],
    candidates: Dict[str, Any],
    expected_candidates: int,
    station_count: Optional[int],
    model: str = DEFAULT_MODEL,
    timings: Optional[Dict[str, Any]] = None,
    max_gap: int = 1,
    diagnostic_notes: Optional[str] = None,
    row_errors: Optional[List[Dict[str, Any]]] = None,
    seq_anomalies: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[Any, Any, int]:
    """Iterates through mismatched station ranges and re-runs extraction.

    Args:
        mismatched_ps: List of mismatched polling station numbers.
        chat: Active Gemini chat.
        file_upload: Uploaded PDF file handle.
        keys: List of API keys.
        key_index: Current API key index.
        pdf_path: Path to local PDF.
        prompt_template: Extraction prompt template.
        all_stations: Master list of stations.
        candidates: Master candidates mapping.
        expected_candidates: Expected candidate count.
        station_count: Optional total station count.
        model: Gemini model identifier.
        timings: Optional timing metrics dictionary.
        max_gap: Maximum gap between station numbers to merge into one rerun range.
        diagnostic_notes: Optional verification failure summary for rerun prompt.
        row_errors: Optional list of row math mismatch dicts for range-specific hints.
        seq_anomalies: Optional list of sequence anomaly dicts for range-specific hints.

    Returns:
        Tuple of (chat, file_upload, key_index).
    """
    ranges = group_station_numbers_into_ranges(mismatched_ps, max_gap=max_gap)
    curr_chat = chat
    curr_file_up = file_upload
    curr_ki = key_index

    for r_start, r_end in ranges:
        print(f"[*] Rerunning extraction for stations {r_start} to {r_end} (model: {model})...")
        range_diag = (
            _build_range_diagnostics(
                r_start, r_end, row_errors or [], seq_anomalies or [], all_stations=all_stations
            )
            or diagnostic_notes
        )
        if range_diag:
            prompt = _format_rerun_prompt(
                prompt_template,
                r_start,
                r_end,
                expected_candidates,
                station_count,
                candidates,
                diagnostic_notes=range_diag,
            )
        else:
            prompt = _format_rerun_prompt(
                prompt_template,
                r_start,
                r_end,
                expected_candidates,
                station_count,
                candidates,
            )
        data, curr_chat, curr_file_up, curr_ki = _extract_rerun_range(
            curr_chat,
            curr_file_up,
            keys,
            curr_ki,
            pdf_path,
            prompt,
            model=model,
            timings=timings,
        )
        if not data:
            print(f"[!] No data returned for rerun range {r_start}-{r_end}.")
            continue

        snapshot = list(all_stations)
        cand_snapshot = dict(candidates)
        old_score = _station_error_score(
            snapshot, expected_candidates, cand_snapshot, station_count
        )

        corrected = _apply_rerun_chunk_results(
            data, all_stations, candidates, expected_candidates
        )
        if corrected > 0:
            new_score = _station_error_score(
                all_stations, expected_candidates, candidates, station_count
            )
            if new_score > old_score:
                all_stations[:] = snapshot
                candidates.clear()
                candidates.update(cand_snapshot)
                print(
                    f"[!] Rolled back rerun for {r_start}-{r_end}: "
                    f"errors increased ({old_score} -> {new_score})."
                )
                continue
        print(f"[+] Corrected {corrected} station(s) in range {r_start}-{r_end}.")

    return curr_chat, curr_file_up, curr_ki


def _expand_shifted_targets(
    targets: List[int],
    seq_anomalies: List[Dict[str, Any]],
    max_span: int = 80,
) -> List[int]:
    """Fills in shifted sl_no spans between duplicate_ps and compensating ps_jump anomalies.

    When a chunk drops or duplicates rows, the intermediate rows between the duplicate
    and the later ps_jump are shifted in sl_no. Filling that span lets the rerun
    re-extract the entire shifted block cleanly in sub-chunks.
    """
    has_dup = any(a.get("type") == "duplicate_ps" for a in seq_anomalies)
    has_jump = any(a.get("type") == "ps_jump" for a in seq_anomalies)
    if not (has_dup and has_jump):
        return targets

    seq_points: List[int] = []
    for a in seq_anomalies:
        if a.get("type") == "duplicate_ps":
            seq_points.extend(int(s) for s in a.get("sl_nos", []) if s is not None)
        elif a.get("type") == "ps_jump":
            for k in ("prev_sl", "curr_sl"):
                if a.get(k) is not None:
                    seq_points.append(int(a[k]))

    seq_sorted = sorted(set(seq_points))
    if len(seq_sorted) < 2:
        return targets

    expanded = set(targets)
    for prev_pt, curr_pt in zip(seq_sorted, seq_sorted[1:]):
        if 1 < (curr_pt - prev_pt) <= max_span:
            expanded.update(range(prev_pt, curr_pt + 1))
    return sorted(expanded)


def _verify_and_rerun_mismatched_stations(
    chat: Any,
    file_upload: Any,
    keys: List[str],
    key_index: int,
    pdf_path: str,
    prompt_template: str,
    all_stations: List[Dict[str, Any]],
    candidates: Dict[str, Any],
    candidates_count: Optional[int],
    station_count: Optional[int],
    max_retries: int = 2,
    model: str = DEFAULT_MODEL,
    timings: Optional[Dict[str, Any]] = None,
) -> Tuple[Any, Any, int]:
    """Verifies that all polling stations have correct candidate count and reruns mismatches.

    Args:
        chat: Active Gemini chat session.
        file_upload: Uploaded PDF file handle.
        keys: List of API keys.
        key_index: Current API key index.
        pdf_path: Local PDF path.
        prompt_template: Extraction prompt template.
        all_stations: Master stations list.
        candidates: Candidates dictionary.
        candidates_count: Optional expected candidate count.
        station_count: Optional expected station count.
        max_retries: Maximum rerun attempts for mismatched stations.
        model: Gemini model identifier.
        timings: Optional timing metrics dictionary.

    Returns:
        Tuple of (chat, file_upload, key_index).
    """
    expected = get_expected_candidate_count(candidates_count, candidates)
    if expected <= 0:
        print("[*] Candidate count verification skipped: candidate count unknown.")
        return chat, file_upload, key_index

    curr_chat = chat
    curr_file_up = file_upload
    curr_ki = key_index
    active_model = model

    for attempt in range(1, max_retries + 1):
        mismatched = find_mismatched_candidate_stations(all_stations, expected, candidates)
        missing_sl = _find_missing_sl_nos(all_stations, station_count) if station_count is not None else []
        row_targets, row_errors = find_row_math_mismatches(all_stations)
        seq_targets, seq_anomalies = find_sequence_anomalies(all_stations)
        targets = sorted(list(set(mismatched) | set(missing_sl) | set(row_targets) | set(seq_targets)))
        targets = _expand_shifted_targets(targets, seq_anomalies)
        if not targets:
            print(
                f"[+] Stations verified: all {len(all_stations)} stations have {expected} candidates, valid row math, and clean sequence."
            )
            break

        preview = str(targets[:10]) + ("..." if len(targets) > 10 else "")
        print(
            f"[!] Verification attempt {attempt}/{max_retries}: "
            f"{len(mismatched)} cand-mismatch, {len(missing_sl)} missing sl_no, "
            f"{len(row_errors)} row-math, {len(seq_anomalies)} sequence/dup-ps issues: {preview}"
        )

        rerun_model = _get_rerun_model(model, attempt, bool(row_errors or seq_anomalies))
        if rerun_model != active_model:
            print(f"[*] Escalating rerun model from {active_model} to {rerun_model}...")
            curr_chat = None
            active_model = rerun_model

        notes_parts: List[str] = []
        if row_errors:
            notes_parts.append(f"- Row math mismatches at sl_no {row_targets[:10]}")
        if seq_anomalies:
            notes_parts.append(f"- Duplicate ps_no or sl_no/ps_no sequence jumps at sl_no {seq_targets[:10]}")
        diag_notes = "\n".join(notes_parts) if notes_parts else None

        if rerun_model != DEFAULT_MODEL or timings is not None or missing_sl or diag_notes:
            rerun_kwargs: Dict[str, Any] = {
                "model": rerun_model,
                "timings": timings,
                "max_gap": 15 if (missing_sl or seq_targets) else 1,
            }
            if diag_notes:
                rerun_kwargs["diagnostic_notes"] = diag_notes
            if row_errors:
                rerun_kwargs["row_errors"] = row_errors
            if seq_anomalies:
                rerun_kwargs["seq_anomalies"] = seq_anomalies
            curr_chat, curr_file_up, curr_ki = _rerun_mismatched_ranges(
                targets,
                curr_chat,
                curr_file_up,
                keys,
                curr_ki,
                pdf_path,
                prompt_template,
                all_stations,
                candidates,
                expected,
                station_count,
                **rerun_kwargs,
            )
        else:
            curr_chat, curr_file_up, curr_ki = _rerun_mismatched_ranges(
                targets,
                curr_chat,
                curr_file_up,
                keys,
                curr_ki,
                pdf_path,
                prompt_template,
                all_stations,
                candidates,
                expected,
                station_count,
            )

    all_stations.sort(key=station_sort_key)
    return curr_chat, curr_file_up, curr_ki


def _get_int_field(data: Dict[str, Any], *keys: str) -> int:
    """Returns the first non-None key from data cast to int, defaulting to 0."""
    for key in keys:
        val = data.get(key)
        if val is not None:
            return int(val)
    return 0


def _merge_vote_maps(*maps: Optional[Dict[str, Any]]) -> Dict[str, int]:
    """Sums candidate vote dictionaries across multiple sources."""
    combined: Dict[str, int] = {}
    for src in maps:
        if not isinstance(src, dict):
            continue
        for cid, votes in src.items():
            if votes is not None:
                combined[str(cid)] = combined.get(str(cid), 0) + int(votes)
    return combined


def compute_total_votes(
    summary_data: Optional[Dict[str, Any]],
    postal_data: Optional[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """Computes combined total votes by adding polling_station_summary and postal votes.

    Args:
        summary_data: Polling station summary dictionary (EVM totals).
        postal_data: Postal ballot votes dictionary.

    Returns:
        Combined total_votes dictionary, or None if neither input is valid.
    """
    has_summary = is_data_valid(summary_data)
    has_postal = is_data_valid(postal_data)
    if not has_summary and not has_postal:
        return None

    s = summary_data if has_summary and isinstance(summary_data, dict) else {}
    p = postal_data if has_postal and isinstance(postal_data, dict) else {}

    return {
        "v": _merge_vote_maps(s.get("v"), p.get("v")),
        "valid": _get_int_field(s, "valid") + _get_int_field(p, "valid"),
        "nota": _get_int_field(s, "nota") + _get_int_field(p, "nota"),
        "rejected": _get_int_field(s, "rejected", "rej") + _get_int_field(p, "rejected", "rej"),
        "total": _get_int_field(s, "total") + _get_int_field(p, "total"),
        "tendered": s.get("tendered"),
    }


def _find_missing_sl_nos(all_st: List[Dict[str, Any]], station_count: int) -> List[int]:
    """Returns sorted list of missing sl_no values in 1..station_count when sl_no is tracked."""
    sl_set = {
        extract_station_number(s.get("sl_no"))
        for s in all_st
        if isinstance(s, dict) and s.get("sl_no") is not None
    }
    valid_sl = {n for n in sl_set if n is not None}
    if not valid_sl:
        return []
    return [i for i in range(1, station_count + 1) if i not in valid_sl]


def _find_duplicate_ps_nos(stations: List[Dict[str, Any]]) -> List[str]:
    """Returns sorted list of ps_no strings appearing more than once."""
    ps_counts: Dict[str, int] = {}
    for s in stations:
        raw_ps = s.get("ps_no") if s.get("ps_no") is not None else s.get("ps")
        if raw_ps is not None:
            k = str(raw_ps).strip()
            ps_counts[k] = ps_counts.get(k, 0) + 1
    return sorted(k for k, cnt in ps_counts.items() if cnt > 1)


def deduplicate_and_check_stations(
    stations: List[Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], List[int], List[str]]:
    """Removes duplicate sl_no (and duplicate ps_no when sl_no is absent) and reports duplicate ps_nos.

    Args:
        stations: List of extracted polling station dictionaries.

    Returns:
        Tuple of (deduplicated_stations, removed_duplicate_sl_nos, remaining_duplicate_ps_nos).
    """
    deduped: List[Dict[str, Any]] = []
    seen_sl: Dict[int, int] = {}
    seen_ps_no_sl: set[str] = set()
    removed_sls: List[int] = []

    for s in stations:
        if not isinstance(s, dict):
            continue
        sl = extract_station_number(s.get("sl_no"))
        raw_ps = s.get("ps_no") if s.get("ps_no") is not None else s.get("ps")
        ps_key = str(raw_ps).strip() if raw_ps is not None else ""

        if sl is None:
            if ps_key and ps_key in seen_ps_no_sl:
                continue
            if ps_key:
                seen_ps_no_sl.add(ps_key)
            deduped.append(s)
            continue

        if sl in seen_sl:
            removed_sls.append(sl)
            prev_idx = seen_sl[sl]
            if (deduped[prev_idx].get("total") or 0) == 0 and (s.get("total") or 0) > 0:
                deduped[prev_idx] = s
            continue
        seen_sl[sl] = len(deduped)
        deduped.append(s)

    return deduped, sorted(list(set(removed_sls))), _find_duplicate_ps_nos(deduped)


def _sum_vote_map(votes: Any) -> int:
    """Sums integer vote counts in a station vote dictionary."""
    if not isinstance(votes, dict):
        return 0
    total = 0
    for val in votes.values():
        if val is not None:
            total += int(val)
    return total


def _detect_nota_included_in_valid(stations: List[Dict[str, Any]]) -> bool:
    """Detects whether the Form-20 'valid' column already includes NOTA votes.

    Args:
        stations: List of polling station dictionaries.

    Returns:
        True if majority of stations with NOTA > 0 have valid == sum(v) + nota.
    """
    excl_hits = 0
    incl_hits = 0
    for s in stations:
        if not isinstance(s, dict):
            continue
        nota = _get_int_field(s, "nota")
        valid = s.get("valid")
        if nota <= 0 or valid is None:
            continue
        v_sum = _sum_vote_map(s.get("v"))
        if int(valid) == v_sum:
            excl_hits += 1
        elif int(valid) == v_sum + nota:
            incl_hits += 1
    return incl_hits > excl_hits


def _check_single_station_math(
    station: Dict[str, Any], nota_in_valid: bool
) -> Optional[Dict[str, Any]]:
    """Checks horizontal row math for a single polling station.

    Args:
        station: Polling station dictionary.
        nota_in_valid: Whether the PDF's 'valid' column includes NOTA.

    Returns:
        Dictionary describing the math mismatch, or None if valid.
    """
    if not isinstance(station, dict):
        return None
    v_sum = _sum_vote_map(station.get("v"))
    nota = _get_int_field(station, "nota")
    rej = _get_int_field(station, "rej", "rejected")
    valid = station.get("valid")
    total = station.get("total")

    expected_valid = v_sum + nota if nota_in_valid else v_sum
    expected_total = v_sum + nota + rej

    valid_ok = valid is None or int(valid) == expected_valid
    total_ok = total is None or int(total) == expected_total
    if valid_ok and total_ok:
        return None

    return {
        "sl_no": station.get("sl_no"),
        "ps_no": station.get("ps_no") if station.get("ps_no") is not None else station.get("ps"),
        "v_sum": v_sum,
        "nota": nota,
        "rej": rej,
        "actual_valid": valid,
        "expected_valid": expected_valid,
        "actual_total": total,
        "expected_total": expected_total,
    }


def find_row_math_mismatches(
    stations: List[Dict[str, Any]],
) -> Tuple[List[int], List[Dict[str, Any]]]:
    """Finds stations whose candidate vote sum does not match valid/total columns.

    Args:
        stations: List of extracted polling stations.

    Returns:
        Tuple of (sorted target sl_no/ps_no ints, list of mismatch detail dicts).
    """
    nota_in_valid = _detect_nota_included_in_valid(stations)
    targets: List[int] = []
    details: List[Dict[str, Any]] = []

    for s in stations:
        err = _check_single_station_math(s, nota_in_valid)
        if not err:
            continue
        details.append(err)
        raw_num = err["sl_no"] if err["sl_no"] is not None else err["ps_no"]
        num = extract_station_number(raw_num)
        if num is not None:
            targets.append(num)

    return sorted(list(set(targets))), details


def _aggregate_station_columns(
    stations: List[Dict[str, Any]],
) -> Tuple[Dict[str, int], Dict[str, int]]:
    """Aggregates candidate votes and summary totals across all extracted stations."""
    actual_v: Dict[str, int] = {}
    actual_fields = {"valid": 0, "nota": 0, "rej": 0, "total": 0}
    for s in stations:
        if not isinstance(s, dict):
            continue
        actual_v = _merge_vote_maps(actual_v, s.get("v"))
        actual_fields["valid"] += _get_int_field(s, "valid")
        actual_fields["nota"] += _get_int_field(s, "nota")
        actual_fields["rej"] += _get_int_field(s, "rej", "rejected")
        actual_fields["total"] += _get_int_field(s, "total")
    return actual_v, actual_fields


def _compute_candidate_diffs(
    actual_v: Dict[str, int], summary_v: Dict[str, Any]
) -> Dict[str, Dict[str, int]]:
    """Computes per-candidate vote differences between station sums and summary."""
    cand_diffs: Dict[str, Dict[str, int]] = {}
    all_cids = sorted(
        set(actual_v.keys()) | set(str(k) for k in summary_v.keys()),
        key=lambda x: int(x) if str(x).isdigit() else 9999,
    )
    for cid in all_cids:
        exp = int(summary_v.get(cid) or 0)
        act = int(actual_v.get(cid) or 0)
        if exp != act:
            cand_diffs[cid] = {"expected": exp, "actual": act, "diff": act - exp}
    return cand_diffs


def _compute_field_diffs(
    actual_fields: Dict[str, int], summary_data: Dict[str, Any]
) -> Dict[str, Dict[str, int]]:
    """Computes summary field differences (valid, nota, rej, total)."""
    field_diffs: Dict[str, Dict[str, int]] = {}
    for field in ("valid", "nota", "rej", "total"):
        exp_val = summary_data.get(field)
        if field == "rej" and exp_val is None:
            exp_val = summary_data.get("rejected")
        if exp_val is not None and int(exp_val) != actual_fields[field]:
            field_diffs[field] = {
                "expected": int(exp_val),
                "actual": actual_fields[field],
                "diff": actual_fields[field] - int(exp_val),
            }
    return field_diffs


def find_column_sum_mismatches(
    stations: List[Dict[str, Any]],
    summary_data: Optional[Dict[str, Any]],
) -> Dict[str, Any]:
    """Compares vertical column sums across stations against polling_station_summary.

    Args:
        stations: List of extracted polling stations.
        summary_data: Extracted polling_station_summary dictionary.

    Returns:
        Dictionary with 'matches' bool, 'candidate_diffs', and 'field_diffs'.
    """
    if not is_data_valid(summary_data) or not isinstance(summary_data, dict):
        return {"matches": False, "reason": "missing_summary", "candidate_diffs": {}, "field_diffs": {}}

    actual_v, actual_fields = _aggregate_station_columns(stations)
    summary_v = summary_data.get("v") if isinstance(summary_data.get("v"), dict) else {}
    cand_diffs = _compute_candidate_diffs(actual_v, summary_v)
    field_diffs = _compute_field_diffs(actual_fields, summary_data)

    return {
        "matches": len(cand_diffs) == 0 and len(field_diffs) == 0,
        "candidate_diffs": cand_diffs,
        "field_diffs": field_diffs,
    }


def _station_target_num(station: Dict[str, Any]) -> Optional[int]:
    """Returns sl_no integer if available, else base ps_no integer."""
    raw = station.get("sl_no") if station.get("sl_no") is not None else (
        station.get("ps_no") if station.get("ps_no") is not None else station.get("ps")
    )
    return extract_station_number(raw)


def _extract_station_ids(station: Dict[str, Any]) -> Tuple[Optional[int], Optional[int], str, Optional[int]]:
    """Extracts (target_num, sl_num, ps_key, base_ps) from a station dict."""
    t_num = _station_target_num(station)
    sl_num = extract_station_number(station.get("sl_no"))
    raw_ps = station.get("ps_no") if station.get("ps_no") is not None else station.get("ps")
    ps_key = str(raw_ps).strip() if raw_ps is not None else ""
    return t_num, sl_num, ps_key, extract_station_number(ps_key)


def _check_station_order_step(
    prev_state: Tuple[Optional[int], Optional[int], Optional[int]],
    curr_ids: Tuple[Optional[int], Optional[int], str, Optional[int]],
) -> Tuple[List[int], List[Dict[str, Any]]]:
    """Checks sl_no < ps_no and consecutive ps_no jump anomalies for one row."""
    prev_sl, prev_base, prev_target = prev_state
    t_num, sl_num, ps_key, base_ps = curr_ids
    targets: List[int] = []
    anomalies: List[Dict[str, Any]] = []

    if sl_num is not None and base_ps is not None and sl_num < base_ps:
        anomalies.append({"type": "sl_lt_ps", "sl_no": sl_num, "ps_no": ps_key})
        targets.append(sl_num)

    consecutive_sl = sl_num is None or prev_sl is None or (sl_num - prev_sl) == 1
    if consecutive_sl and prev_base is not None and base_ps is not None:
        step = base_ps - prev_base
        if step < 0 or step > 1:
            anomalies.append({
                "type": "ps_jump",
                "prev_sl": prev_target,
                "prev_ps": prev_base,
                "curr_sl": t_num,
                "curr_ps": ps_key,
            })
            targets.extend(n for n in (prev_target, t_num) if n is not None)

    return targets, anomalies


def find_sequence_anomalies(
    stations: List[Dict[str, Any]],
) -> Tuple[List[int], List[Dict[str, Any]]]:
    """Detects sl_no/ps_no ordering jumps, sl_no < ps_no inversions, and duplicate ps_nos.

    Args:
        stations: List of extracted polling stations.

    Returns:
        Tuple of (sorted target sl_no ints to rerun, list of anomaly detail dicts).
    """
    ordered = sorted([s for s in stations if isinstance(s, dict)], key=station_sort_key)
    targets: List[int] = []
    anomalies: List[Dict[str, Any]] = []
    ps_occurrences: Dict[str, List[int]] = {}
    prev_state: Tuple[Optional[int], Optional[int], Optional[int]] = (None, None, None)

    for s in ordered:
        curr_ids = _extract_station_ids(s)
        t_num, sl_num, ps_key, base_ps = curr_ids
        if ps_key and t_num is not None:
            ps_occurrences.setdefault(ps_key, []).append(t_num)

        step_targets, step_anomalies = _check_station_order_step(prev_state, curr_ids)
        targets.extend(step_targets)
        anomalies.extend(step_anomalies)

        next_base = base_ps if base_ps is not None else prev_state[1]
        next_target = t_num if base_ps is not None else prev_state[2]
        prev_state = (sl_num, next_base, next_target)

    for ps_key, sl_list in ps_occurrences.items():
        if len(sl_list) > 1:
            anomalies.append({"type": "duplicate_ps", "ps_no": ps_key, "sl_nos": sl_list})
            targets.extend(sl_list)

    return sorted(list(set(targets))), anomalies


def verify_extraction_data(data: Dict[str, Any]) -> Dict[str, Any]:
    """Runs full structural, sequence, and horizontal/vertical math verification.

    Args:
        data: Complete extracted constituency JSON dictionary.

    Returns:
        Structured verification report dictionary with 'status' ('PASS' or 'NEEDS_REVIEW').
    """
    meta = data.get("meta") if isinstance(data.get("meta"), dict) else {}
    cand = data.get("candidates") if isinstance(data.get("candidates"), dict) else {}
    stations = data.get("stations") if isinstance(data.get("stations"), list) else []
    summary = data.get("polling_station_summary")
    postal = data.get("postal")

    station_count = meta.get("total_stations")
    candidates_count = meta.get("total_candidates")
    expected_c = get_expected_candidate_count(candidates_count, cand)

    mismatched_c = find_mismatched_candidate_stations(stations, expected_c, cand)
    missing_sl = _find_missing_sl_nos(stations, int(station_count)) if station_count else []
    dup_ps = _find_duplicate_ps_nos(stations)
    row_targets, row_errors = find_row_math_mismatches(stations)
    seq_targets, seq_anomalies = find_sequence_anomalies(stations)
    col_check = find_column_sum_mismatches(stations, summary)

    passed = (
        len(mismatched_c) == 0
        and len(missing_sl) == 0
        and len(dup_ps) == 0
        and len(row_errors) == 0
        and len(seq_anomalies) == 0
        and col_check.get("matches", False)
        and is_data_valid(postal)
        and (station_count is None or len(stations) == int(station_count))
    )

    return {
        "status": "PASS" if passed else "NEEDS_REVIEW",
        "actual_station_count": len(stations),
        "expected_station_count": station_count,
        "missing_sl_nos": missing_sl,
        "duplicate_ps_nos": dup_ps,
        "mismatched_candidate_stations": mismatched_c,
        "row_math_errors_count": len(row_errors),
        "row_math_errors": row_errors,
        "row_math_targets": row_targets,
        "sequence_anomalies_count": len(seq_anomalies),
        "sequence_anomalies": seq_anomalies,
        "sequence_targets": seq_targets,
        "column_sum_matches": col_check.get("matches", False),
        "column_sum_diffs": col_check,
    }


def _save_extraction_results(
    out_path: str,
    meta: Dict[str, Any],
    cand: Dict[str, Any],
    all_st: List[Dict[str, Any]],
    state: Dict[str, Any],
    candidates_count: Optional[int] = None,
    station_count: Optional[int] = None,
    timings: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Saves the extracted results to a JSON file and returns the dictionary.

    Args:
        out_path: Destination JSON file path.
        meta: Constituency metadata dictionary.
        cand: Candidate dictionary.
        all_st: List of all extracted polling stations.
        state: State dictionary containing postal and summary data.
        candidates_count: Optional expected candidates count.
        station_count: Optional expected station count.
        timings: Optional timing metrics dictionary.

    Returns:
        The complete extraction results dictionary.
    """
    if station_count is not None:
        meta["total_stations"] = station_count
    if candidates_count is not None:
        meta["total_candidates"] = candidates_count

    all_st, removed_dup_sls, duplicate_ps = deduplicate_and_check_stations(all_st)
    if removed_dup_sls:
        print(f"[*] Removed {len(removed_dup_sls)} duplicate sl_no station(s): {removed_dup_sls[:10]}")
    if duplicate_ps:
        print(f"[!] Warning: {len(duplicate_ps)} duplicate ps_no value(s) detected: {duplicate_ps[:10]}")

    expected_c_count = get_expected_candidate_count(candidates_count, cand)
    mismatched = find_mismatched_candidate_stations(all_st, expected_c_count, cand)

    verif = verify_extraction_data({
        "meta": meta,
        "candidates": cand,
        "stations": all_st,
        "postal": state.get("postal_data"),
        "polling_station_summary": state.get("summary_data"),
    })

    validation_info: Dict[str, Any] = {
        "status": verif["status"],
        "actual_station_count": len(all_st),
        "mismatched_candidate_stations_count": len(mismatched),
        "candidate_count_per_station_matches": len(mismatched) == 0,
        "no_duplicate_ps_no": len(duplicate_ps) == 0,
        "postal_present": is_data_valid(state.get("postal_data")),
        "summary_present": is_data_valid(state.get("summary_data")),
        "total_votes_present": is_data_valid(state.get("total_votes_data")),
        "row_math_errors_count": verif["row_math_errors_count"],
        "sequence_anomalies_count": verif["sequence_anomalies_count"],
        "column_sum_matches": verif["column_sum_matches"],
    }
    if verif["row_math_errors"]:
        validation_info["row_math_errors"] = verif["row_math_errors"][:20]
    if verif["sequence_anomalies"]:
        validation_info["sequence_anomalies"] = verif["sequence_anomalies"][:20]
    if not verif["column_sum_matches"]:
        validation_info["column_sum_diffs"] = verif["column_sum_diffs"]
    if removed_dup_sls:
        validation_info["removed_duplicate_sl_nos"] = removed_dup_sls
    if duplicate_ps:
        validation_info["duplicate_ps_nos"] = duplicate_ps
    if mismatched:
        validation_info["mismatched_stations"] = mismatched
    if station_count is not None:
        validation_info["expected_station_count"] = station_count
        validation_info["station_count_matches"] = len(all_st) == station_count
        missing_sl = _find_missing_sl_nos(all_st, station_count)
        if missing_sl:
            validation_info["missing_sl_nos"] = missing_sl
    if candidates_count is not None:
        validation_info["expected_candidate_count"] = candidates_count
        validation_info["candidate_count_matches"] = len(cand) == candidates_count

    res = {
        "meta": meta,
        "candidates": cand,
        "stations": all_st,
        "postal": state.get("postal_data"),
        "polling_station_summary": state.get("summary_data"),
        "total_votes": state.get("total_votes_data"),
        "validation": validation_info,
    }
    t_save = time.time()
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(res, f, indent=2)
    dur_save = time.time() - t_save
    if timings is not None:
        timings["save_time"] = timings.get("save_time", 0.0) + dur_save

    print(f"[+] Saved to {out_path}")
    return res


def print_performance_summary(metrics: Dict[str, Any]) -> None:
    """Prints a structured performance breakdown table of extraction execution.

    Args:
        metrics: Dictionary containing elapsed times for all pipeline phases.
    """
    total_elapsed = time.time() - metrics.get("start_time", time.time())
    chunk_count = metrics.get("chunk_count", 0)
    api_time = metrics.get("api_time", 0.0)
    parse_time = metrics.get("parse_time", 0.0)
    save_time = metrics.get("save_time", 0.0)

    avg_chunk = (total_elapsed / chunk_count) if chunk_count > 0 else 0.0

    def _pct(t: float) -> str:
        pct = (t / total_elapsed * 100) if total_elapsed > 0 else 0.0
        return f"{pct:5.1f}%"

    print("\n" + "=" * 62)
    print("           ⏱️  EXTRACTION PERFORMANCE BREAKDOWN")
    print("=" * 62)
    print(f"Total Pipeline Runtime : {total_elapsed:.2f}s across {chunk_count} chunk(s)")
    if chunk_count > 0:
        print(f"Average Time Per Chunk : {avg_chunk:.2f}s")
    print("-" * 62)
    print(f"{'Execution Phase':<28} {'Time (s)':>12} {'Share (%)':>14}")
    print("-" * 62)
    print(f"{'Gemini API (LLM inference)':<28} {api_time:>11.2f}s {_pct(api_time):>14}")
    print(f"{'JSON Parse & Repair':<28} {parse_time:>11.3f}s {_pct(parse_time):>14}")
    print(f"{'Disk Save I/O':<28} {save_time:>11.2f}s {_pct(save_time):>14}")
    other_time = max(0.0, total_elapsed - (api_time + parse_time + save_time))
    print(f"{'PDF Upload / Processing / Wait':<28} {other_time:>11.2f}s {_pct(other_time):>14}")
    print("=" * 62 + "\n")


def _adjust_next_chunk_range(
    ns: Optional[int],
    ne: Optional[int],
    chunk_size: Optional[int],
    station_count: Optional[int],
) -> Tuple[Optional[int], Optional[int]]:
    """Calculates adjusted range boundaries if custom chunk size is provided.

    Args:
        ns: Next start station.
        ne: Next end station.
        chunk_size: Optional custom chunk size.
        station_count: Optional max station count.

    Returns:
        Tuple of (adjusted_start, adjusted_end).
    """
    if ns is None or ne is None or chunk_size is None:
        return ns, ne
    adj_ne = ns + chunk_size - 1
    if station_count is not None:
        adj_ne = min(adj_ne, station_count)
    return ns, adj_ne


def _should_stop_after_chunk(
    ns: Optional[int],
    state: Dict[str, Any],
    tried_spec: bool,
) -> Tuple[bool, bool]:
    """Checks whether the extraction loop should terminate or request summary.

    Args:
        ns: Next start station number.
        state: State dictionary containing summary/postal data.
        tried_spec: Whether dedicated summary was already attempted.

    Returns:
        Tuple of (should_stop, updated_tried_spec).
    """
    if ns:
        return False, tried_spec
    if _has_completed_summary_and_postal(state):
        return True, tried_spec
    if not tried_spec:
        print("[*] Requesting postal/summary specifically...")
        return False, True
    return True, tried_spec


def _run_extraction_loop(
    chat: Any,
    file_up: Any,
    keys: List[str],
    ki: int,
    pdf_path: str,
    prompt_template: str,
    all_st: List[Dict[str, Any]],
    cand: Dict[str, Any],
    meta: Dict[str, Any],
    state: Dict[str, Any],
    start: int,
    end: int,
    candidates_count: Optional[int],
    station_count: Optional[int],
    model: str,
    chunk_size: Optional[int],
    metrics: Dict[str, Any],
) -> Tuple[Any, Any, int]:
    """Runs the sequential chunk extraction loop for polling station data.

    Args:
        chat: Active chat instance.
        file_up: Uploaded PDF file handle.
        keys: Available Gemini API keys.
        ki: Current key index.
        pdf_path: Path to Form-20 PDF.
        prompt_template: Prompt template text.
        all_st: Master stations list.
        cand: Master candidates dictionary.
        meta: Constituency metadata dictionary.
        state: State dictionary for postal/summary.
        start: Starting station number.
        end: Ending station number.
        candidates_count: Optional expected candidates count.
        station_count: Optional expected station count.
        model: Gemini model identifier.
        chunk_size: Optional fixed chunk size.
        metrics: Performance metrics dictionary.

    Returns:
        Tuple of (chat, file_up, key_index).
    """
    ce = 0
    tried_spec = False
    curr_chat = chat
    curr_file_up = file_up
    curr_ki = ki

    while True:
        if station_count and start > station_count:
            break

        if not curr_chat:
            _, curr_file_up, curr_chat = _init_gemini_chat(keys, curr_ki, pdf_path, model=model)
            if not curr_chat:
                break

        prompt = _format_extraction_prompt(
            prompt_template, start, end, candidates_count, station_count
        )
        print(f"[*] Extracting stations {start} to {end}...")

        data, key_exhausted = _try_extract_chunk(
            curr_chat, curr_file_up, prompt, keys, curr_ki, timings=metrics
        )
        if key_exhausted:
            curr_ki, _, curr_file_up, curr_chat = _handle_exhausted_key(
                keys, curr_ki, pdf_path, model=model
            )
            if not curr_chat:
                break
            continue
        if not data:
            break

        metrics["chunk_count"] = metrics.get("chunk_count", 0) + 1
        new = _update_extracted_data(data, all_st, cand, meta, state)
        ns, ne, ce = _determine_next_range(
            data, start, end, cand, new, ce, station_count, candidates_count
        )
        ns, ne = _adjust_next_chunk_range(ns, ne, chunk_size, station_count)

        should_stop, tried_spec = _should_stop_after_chunk(ns, state, tried_spec)
        if should_stop:
            break
        if ns:
            start, end = ns, ne

        if start > 1000:
            break

    return curr_chat, curr_file_up, curr_ki


def _resolve_counts_from_meta(
    meta: Dict[str, Any],
    candidates_count: Optional[int],
    station_count: Optional[int],
) -> Tuple[Optional[int], Optional[int]]:
    """Fills missing candidates_count and station_count from existing JSON meta if available."""
    if candidates_count is None:
        m_cand = extract_station_number(meta.get("total_candidates"))
        if m_cand is not None and m_cand > 0:
            candidates_count = m_cand
    if station_count is None:
        m_st = extract_station_number(meta.get("total_stations"))
        if m_st is not None and m_st > 0:
            station_count = m_st
    return candidates_count, station_count


def _clean_pdf_cell(val: Any) -> str:
    """Normalizes a pdfplumber table cell string."""
    if val is None:
        return ""
    return " ".join(str(val).split()).strip()


def _parse_int_cell(val: Any) -> Optional[int]:
    """Parses a numeric table cell into an int, returning None if non-numeric."""
    cleaned = _clean_pdf_cell(val).replace(",", "")
    if not cleaned:
        return None
    if cleaned.isdigit():
        return int(cleaned)
    return None


def _unreverse_header_text(val: Any) -> str:
    """Reverses vertical/rotated pdfplumber header text when appropriate."""
    raw = str(val or "").strip()
    if not raw:
        return ""
    rev = " ".join(raw[::-1].split()).strip()
    # Rotated TN Form-20 headers often end with reversed initials like '.K' or '.P.E'
    if re.search(r"\.[A-Z]$", raw.split("\n")[-1].strip()):
        return rev
    return " ".join(raw.split()).strip()


def _header_variants(raw_cell: Any) -> Tuple[str, str]:
    """Returns (normal_lower_nospace, reversed_lower_nospace) for rotated header matching."""
    raw = str(raw_cell or "").strip()
    nospace = "".join(raw.split()).lower()
    return nospace, nospace[::-1]


def _match_trailing_col_role(header_text: str) -> Optional[str]:
    """Maps a trailing summary column header (normal or rotated) to its JSON key."""
    norm, rev = _header_variants(header_text)
    for txt in (norm, rev):
        if "castinfavour" in txt or "favourof" in txt:
            return None
    for txt in (norm, rev):
        if "tender" in txt:
            return "tendered"
        if "nota" in txt or "noneoftheabove" in txt or "noneofabove" in txt:
            return "nota"
        if "reject" in txt:
            return "rej"
        if "valid" in txt and "elector" not in txt:
            return "valid"
        if txt == "total" or ("total" in txt and "elector" not in txt and "assembly" not in txt):
            return "total"
    return None


def _is_col_number_row(cells: List[str]) -> bool:
    """Returns True if row is a column-index header row (1, 2, 3... or [1], [2]...)."""
    if len(cells) < 4:
        return False
    nums: List[int] = []
    for c in cells:
        s = c.strip("[]() ")
        if not s.isdigit():
            return False
        nums.append(int(s))
    return (
        nums[0] == 1
        and nums[1] == 2
        and nums[2] == 3
        and all(nums[i] < nums[i + 1] for i in range(len(nums) - 1))
    )


def _extract_table_header_rows(table: List[List[Any]]) -> Tuple[List[List[str]], int]:
    """Splits leading header rows from the first data row index."""
    header_rows: List[List[str]] = []
    data_start_idx = 0
    for idx, row in enumerate(table[:8]):
        cells = [_clean_pdf_cell(c) for c in row]
        if _is_col_number_row(cells):
            data_start_idx = idx + 1
            continue
        first_num = extract_station_number(cells[0]) if cells else None
        int_cells = sum(1 for c in cells[1:] if _parse_int_cell(c) is not None)
        if first_num is not None and len(cells) > 3 and int_cells >= 3:
            data_start_idx = idx
            break
        # Skip full-width title/banner rows where only column 0 has text.
        if cells and cells[0] and all(not c for c in cells[1:]):
            data_start_idx = idx + 1
            continue
        header_rows.append(cells)
        data_start_idx = idx + 1
    return header_rows, data_start_idx


def _classify_id_column(parts: List[str]) -> Optional[str]:
    """Classifies a header column as 'ps_no', 'sl_no', or None."""
    for part in parts:
        norm, rev = _header_variants(part)
        for txt in (norm, rev):
            if ("pollingstation" in txt or "psno" in txt) and "name" not in txt:
                return "ps"
            if ("sl.no" in txt or "slno" in txt or "s.no" in txt or "serialno" in txt) and (
                "polling" not in txt and "station" not in txt
            ):
                return "sl"
    return None


def _map_header_columns(
    header_rows: List[List[str]],
) -> Tuple[Optional[int], Optional[int], Dict[str, int]]:
    """Maps header cells (checking both normal and rotated text) to column roles."""
    num_cols = max(len(r) for r in header_rows)
    sl_idx: Optional[int] = None
    ps_idx: Optional[int] = None
    trailing: Dict[str, int] = {}

    for c_idx in range(num_cols):
        parts = [r[c_idx] for r in header_rows if c_idx < len(r) and r[c_idx]]
        joined = " ".join(parts).strip()
        if not joined or "assemblyconstituency" in "".join(joined.split()).lower():
            continue

        id_role = _classify_id_column(parts + [joined])
        if id_role == "ps" and ps_idx is None:
            ps_idx = c_idx
            continue
        if id_role == "sl" and sl_idx is None:
            sl_idx = c_idx
            continue

        for part in parts + [joined]:
            role = _match_trailing_col_role(part)
            if role and role not in trailing:
                trailing[role] = c_idx
                break

    return sl_idx, ps_idx, trailing


def _build_cand_names(
    table: List[List[Any]], data_start_idx: int, cand_indices: List[int]
) -> Dict[str, Dict[str, str]]:
    """Extracts candidate name mapping from Form-20 header rows."""
    cand_names: Dict[str, Dict[str, str]] = {}
    name_row_idx = 0
    for idx in range(min(data_start_idx, len(table))):
        row = table[idx]
        non_empty = sum(1 for c_idx in cand_indices if c_idx < len(row) and _clean_pdf_cell(row[c_idx]))
        if non_empty >= max(1, len(cand_indices) // 2):
            joined = " ".join(_clean_pdf_cell(row[c]) for c in cand_indices if c < len(row)).lower()
            if "valid votes cast" not in joined:
                name_row_idx = idx
                break
    name_row = table[name_row_idx]
    for pos, c_idx in enumerate(cand_indices, start=1):
        raw_name = name_row[c_idx] if c_idx < len(name_row) else ""
        cand_names[str(pos)] = {"name": _unreverse_header_text(raw_name) or f"Candidate {pos}"}
    return cand_names


def _filter_candidate_indices(
    col_headers: List[str],
    sample_row: List[Any],
    id_end: int,
    trail_start: int,
) -> List[int]:
    """Selects numeric candidate vote column indices between station IDs and trailing totals."""
    cand_indices: List[int] = []
    for c in range(id_end + 1, trail_start):
        norm, rev = _header_variants(col_headers[c])
        if "elector" in norm or "elector" in rev or "name" in norm or "name" in rev:
            continue
        if sample_row and c < len(sample_row) and _parse_int_cell(sample_row[c]) is None:
            continue
        cand_indices.append(c)
    return cand_indices


def _find_electors_col_idx(col_headers: List[str]) -> Optional[int]:
    """Finds the column index for 'Total Electors' if present in the table header."""
    for c_idx, h_text in enumerate(col_headers):
        norm, rev = _header_variants(h_text)
        for txt in (norm, rev):
            if "elector" in txt and "assembly" not in txt:
                return c_idx
    return None


def _identify_pdfplumber_columns(table: List[List[Any]]) -> Optional[Dict[str, Any]]:
    """Identifies column indices for a Form-20 pdfplumber table."""
    if not table or len(table) < 2:
        return None

    header_rows, data_start_idx = _extract_table_header_rows(table)
    if not header_rows:
        return None

    num_cols = max(len(r) for r in header_rows)
    col_headers = [
        " ".join(r[c] for r in header_rows if c < len(r) and r[c]).strip()
        for c in range(num_cols)
    ]
    sl_idx, ps_idx, trailing = _map_header_columns(header_rows)
    if ps_idx is None or "total" not in trailing:
        return None

    id_end = max(i for i in (sl_idx, ps_idx) if i is not None)
    sample_row = table[data_start_idx] if data_start_idx < len(table) else []
    cand_indices = _filter_candidate_indices(col_headers, sample_row, id_end, min(trailing.values()))
    if not cand_indices:
        return None

    return {
        "sl_idx": sl_idx,
        "ps_idx": ps_idx,
        "electors_idx": _find_electors_col_idx(col_headers),
        "cand_indices": cand_indices,
        "trailing": trailing,
        "data_start_idx": data_start_idx,
        "cand_names": _build_cand_names(table, data_start_idx, cand_indices),
    }


def _extract_row_votes_and_totals(
    row: List[Any], col_map: Dict[str, Any]
) -> Optional[Tuple[Dict[str, int], Dict[str, Optional[int]]]]:
    """Extracts candidate vote map and trailing totals from a pdfplumber row."""
    cand_indices: List[int] = col_map["cand_indices"]
    trailing: Dict[str, int] = col_map["trailing"]
    votes: Dict[str, int] = {}

    for pos, c_idx in enumerate(cand_indices, start=1):
        if c_idx >= len(row):
            return None
        val = _parse_int_cell(row[c_idx])
        if val is None:
            return None
        votes[str(pos)] = val

    totals: Dict[str, Optional[int]] = {}
    for role, c_idx in trailing.items():
        totals[role] = _parse_int_cell(row[c_idx]) if c_idx < len(row) else None

    if totals.get("total") is None:
        return None
    return votes, totals


def _classify_summary_row_label(label: str) -> Optional[str]:
    """Classifies a non-station Form-20 summary row label."""
    low = label.lower()
    if "postal" in low:
        return "postal"
    if "recorded at polling" in low or "polled at polling" in low or "polling stations" in low:
        return "summary"
    if "total votes polled" in low:
        return "total_votes"
    return None


def _parse_pdfplumber_page_tables(
    tables: List[List[List[Any]]],
    prev_col_map: Optional[Dict[str, Any]],
    start_sl_no: int = 1,
) -> Tuple[List[Dict[str, Any]], Optional[Dict[str, Any]], Dict[str, Any]]:
    """Parses all Form-20 tables on a single digital PDF page."""
    page_stations: List[Dict[str, Any]] = []
    page_meta: Dict[str, Any] = {}
    col_map = prev_col_map
    next_sl_no = start_sl_no

    for table in tables:
        detected = _identify_pdfplumber_columns(table)
        if detected is not None:
            col_map = detected
            start_row = detected["data_start_idx"]
        elif col_map is not None:
            start_row = 0
        else:
            continue

        for row in table[start_row:]:
            if not row or len(row) <= col_map["ps_idx"]:
                continue
            ps_raw = _clean_pdf_cell(row[col_map["ps_idx"]])
            sl_raw = _clean_pdf_cell(row[col_map["sl_idx"]]) if col_map["sl_idx"] is not None else ""
            row_label = f"{sl_raw} {ps_raw}".strip()

            summary_kind = _classify_summary_row_label(row_label)
            parsed = _extract_row_votes_and_totals(row, col_map)
            if not parsed:
                continue
            votes, totals = parsed
            electors_idx = col_map.get("electors_idx")
            electors_val = (
                _parse_int_cell(row[electors_idx])
                if electors_idx is not None and electors_idx < len(row)
                else None
            )

            if summary_kind:
                summary_entry: Dict[str, Any] = {
                    "v": votes,
                    "valid": totals.get("valid"),
                    "rej": totals.get("rej", 0),
                    "nota": totals.get("nota", 0),
                    "total": totals.get("total"),
                }
                if electors_val is not None:
                    summary_entry["electors"] = electors_val
                page_meta[summary_kind] = summary_entry
                continue

            if not ps_raw or extract_station_number(ps_raw) is None:
                continue
            if col_map["sl_idx"] is None:
                assigned_sl: Optional[int] = next_sl_no
                next_sl_no += 1
            else:
                assigned_sl = _parse_int_cell(sl_raw)
            station: Dict[str, Any] = {
                "sl_no": assigned_sl,
                "ps_no": ps_raw,
                "ps": ps_raw,
                "v": votes,
                "valid": totals.get("valid"),
                "rej": totals.get("rej") or 0,
                "nota": totals.get("nota") or 0,
                "total": totals.get("total"),
            }
            if electors_val is not None:
                station["electors"] = electors_val
            if totals.get("tendered") is not None:
                station["tendered"] = totals["tendered"]
            page_stations.append(station)

    return page_stations, col_map, page_meta


def extract_digital_pages_with_pdfplumber(
    pdf_path: str,
    all_st: List[Dict[str, Any]],
    cand: Dict[str, Any],
    state: Dict[str, Any],
) -> Tuple[int, int]:
    """Deterministically extracts digital Form-20 pages via pdfplumber.

    Pages without selectable text (scanned pages) are skipped so the Gemini
    pipeline handles them cleanly.

    Args:
        pdf_path: Local path to the Form-20 PDF.
        all_st: Master list of extracted polling stations to append to.
        cand: Master candidates dictionary to populate if empty.
        state: Master state dictionary for postal/summary/total_votes.

    Returns:
        Tuple of (digital_pages_extracted, total_pdf_pages).
    """
    try:
        import pdfplumber
    except ImportError:
        return 0, 0

    digital_pages = 0
    total_pages = 0
    col_map: Optional[Dict[str, Any]] = None
    next_sl_no = _next_incremental_sl_no(all_st)

    with pdfplumber.open(pdf_path) as pdf:
        total_pages = len(pdf.pages)
        for page in pdf.pages:
            if not (page.extract_text() or "").strip():
                continue
            tables = page.extract_tables() or []
            if not tables:
                continue
            page_stations, col_map, page_meta = _parse_pdfplumber_page_tables(
                tables, col_map, start_sl_no=next_sl_no
            )
            if not page_stations and not page_meta:
                continue

            if page_stations:
                _, row_errors = find_row_math_mismatches(page_stations)
                if len(row_errors) > max(1, len(page_stations) // 4):
                    continue
                _update_stations(page_stations, all_st, state)
                next_sl_no = _next_incremental_sl_no(all_st)
            if col_map and not cand and col_map.get("cand_names"):
                cand.update(col_map["cand_names"])
            if "summary" in page_meta and is_data_valid(page_meta["summary"]):
                state["summary_data"] = page_meta["summary"]
            if "postal" in page_meta and is_data_valid(page_meta["postal"]):
                state["postal_data"] = page_meta["postal"]
            if "total_votes" in page_meta and is_data_valid(page_meta["total_votes"]):
                state["total_votes_data"] = page_meta["total_votes"]
            digital_pages += 1

    return digital_pages, total_pages


def _candidates_need_ai_enrichment(cand: Dict[str, Any]) -> bool:
    """Returns True when candidate dicts exist without party/party_short metadata."""
    if not isinstance(cand, dict) or not cand:
        return False
    return any(
        isinstance(v, dict) and not v.get("party") and not v.get("party_short")
        for v in cand.values()
    )


def _enrich_candidates_with_ai(
    chat: Any,
    file_upload: Any,
    keys: List[str],
    key_index: int,
    pdf_path: str,
    cand: Dict[str, Any],
    meta: Dict[str, Any],
    candidates_count: Optional[int],
    model: str = DEFAULT_MODEL,
    timings: Optional[Dict[str, Any]] = None,
) -> Tuple[Any, Any, int]:
    """Extracts clean candidate names, party, and party_short using Gemini AI.

    Used when numeric station rows were extracted deterministically via pdfplumber
    (which can read rotated headers in reverse and lacks party metadata).
    """
    if not _candidates_need_ai_enrichment(cand):
        return chat, file_upload, key_index

    expected = get_expected_candidate_count(candidates_count, cand)
    print(f"[*] Enriching {expected} candidate name(s) and party details using AI...")
    prompt = (
        "Inspect the Form-20 PDF table header on page 1 ONLY.\n"
        f"Extract the Assembly Constituency metadata and ALL {expected} contesting candidates "
        f"(keys '1' to '{expected}') in order from left to right.\n"
        "Do NOT include 'NOTA' / 'NONE OF THE ABOVE' as a candidate.\n"
        "Do NOT extract any polling station vote rows.\n"
        "Return ONLY valid JSON matching:\n"
        "{\n"
        '  "meta": {"election": "...", "year": 2021, "ac_no": 62, "ac_name": "..."},\n'
        '  "candidates": {\n'
        '    "1": {"name": "FULL NAME", "party": "Full Party Name", "party_short": "dmk"}\n'
        "  }\n"
        "}"
    )

    data, curr_chat, curr_file_up, curr_ki = _extract_rerun_range(
        chat,
        file_upload,
        keys,
        key_index,
        pdf_path,
        prompt,
        model=model,
        timings=timings,
    )
    if isinstance(data, dict):
        new_cands = data.get("candidates")
        if isinstance(new_cands, dict) and len(new_cands) >= len(cand):
            for cid, info in new_cands.items():
                if isinstance(info, dict) and info.get("name"):
                    cand[str(cid)] = info
            print(f"[+] Enriched {len(cand)} candidate(s) with AI names and party info.")
        new_meta = data.get("meta")
        if isinstance(new_meta, dict):
            for k in ("election", "year", "ac_no", "ac_name"):
                if new_meta.get(k) is not None and not meta.get(k):
                    meta[k] = new_meta[k]

    return curr_chat, curr_file_up, curr_ki


def extract_polling_data(
    pdf_path: str,
    ac_id: Union[int, str],
    candidates_count: Optional[int] = None,
    station_count: Optional[int] = None,
    model: str = DEFAULT_MODEL,
    chunk_size: Optional[int] = None,
    auto_confirm: bool = False,
) -> Dict[str, Any]:
    """Main extraction loop for Form-20 polling station data.

    Args:
        pdf_path: Path to the local Form-20 PDF file.
        ac_id: Assembly Constituency number/id.
        candidates_count: Optional ground truth count of contesting candidates.
        station_count: Optional ground truth count of polling stations.
        model: Gemini model to use for extraction.
        chunk_size: Optional explicit number of stations per chunk.
        auto_confirm: If True, skips interactive confirmation of detected counts.

    Returns:
        The extracted polling data dictionary.

    Raises:
        ValueError: If no Gemini API keys are configured.
    """
    keys = ensure_api_keys()

    metrics: Dict[str, Any] = {
        "start_time": time.time(),
        "chunk_count": 0,
        "api_time": 0.0,
        "parse_time": 0.0,
        "save_time": 0.0,
    }

    ac_dir = get_ac_dir(ac_id)
    os.makedirs(ac_dir, exist_ok=True)
    out_path = os.path.join(ac_dir, f"{int(ac_id):03d}.json")
    all_st, cand, meta, state, start, end = _load_resumed_state(
        out_path, ac_id, candidates_count, station_count
    )
    if start is not None:
        try:
            dig_pages, tot_pages = extract_digital_pages_with_pdfplumber(
                pdf_path, all_st, cand, state
            )
            if dig_pages > 0:
                print(
                    f"[+] pdfplumber extracted {len(all_st)} station(s) across "
                    f"{dig_pages}/{tot_pages} digital page(s)."
                )
                if candidates_count is None and cand:
                    candidates_count = len(cand)
                resumed_start = _compute_resume_start(all_st)
                if resumed_start is not None:
                    start = resumed_start
        except Exception as e:
            print(f"[!] pdfplumber extraction skipped ({e}); falling back to Gemini.")

    candidates_count, station_count = _resolve_counts_from_meta(
        meta, candidates_count, station_count
    )

    chat: Any = None
    file_up: Any = None
    ki = 0

    if candidates_count is None or station_count is None:
        det_c, det_s, chat, file_up, ki = _detect_counts_from_pdf(
            chat, file_up, keys, ki, pdf_path, model=model, timings=metrics
        )
        eff_c = candidates_count if candidates_count is not None else det_c
        eff_s = station_count if station_count is not None else det_s
        candidates_count, station_count = confirm_counts_with_user(
            eff_c, eff_s, auto_confirm=auto_confirm
        )
        # Persist confirmed counts immediately so re-runs skip count detection.
        if candidates_count is not None or station_count is not None:
            _save_extraction_results(
                out_path,
                meta,
                cand,
                all_st,
                state,
                candidates_count,
                station_count,
                timings=metrics,
            )

    if chunk_size is not None and chunk_size > 0:
        end = start + chunk_size - 1
    else:
        chunk = _calculate_chunk_size(candidates_count, cand)
        end = start + chunk - 1
    if station_count is not None:
        end = min(end, station_count)

    with open(PROMPT_FILE, "r", encoding="utf-8") as f:
        prompt_template = f.read()

    saved = False
    res: Dict[str, Any] = {}
    try:
        chat, file_up, ki = _run_extraction_loop(
            chat=chat,
            file_up=file_up,
            keys=keys,
            ki=ki,
            pdf_path=pdf_path,
            prompt_template=prompt_template,
            all_st=all_st,
            cand=cand,
            meta=meta,
            state=state,
            start=start,
            end=end,
            candidates_count=candidates_count,
            station_count=station_count,
            model=model,
            chunk_size=chunk_size,
            metrics=metrics,
        )

        try:
            chat, file_up, ki = _enrich_candidates_with_ai(
                chat=chat,
                file_upload=file_up,
                keys=keys,
                key_index=ki,
                pdf_path=pdf_path,
                cand=cand,
                meta=meta,
                candidates_count=candidates_count,
                model=model,
                timings=metrics,
            )

            chat, file_up, ki = _ensure_summary_and_postal_recovery(
                chat,
                file_up,
                state,
                cand,
                candidates_count,
                timings=metrics,
                keys=keys,
                key_index=ki,
                pdf_path=pdf_path,
                model=model,
            )

            chat, file_up, ki = _verify_and_rerun_mismatched_stations(
                chat=chat,
                file_upload=file_up,
                keys=keys,
                key_index=ki,
                pdf_path=pdf_path,
                prompt_template=prompt_template,
                all_stations=all_st,
                candidates=cand,
                candidates_count=candidates_count,
                station_count=station_count,
                model=model,
                timings=metrics,
            )
        except Exception as e:
            print(f"[!] Post-extraction recovery/verification warning: {e}")

        res = _save_extraction_results(
            out_path,
            meta,
            cand,
            all_st,
            state,
            candidates_count,
            station_count,
            timings=metrics,
        )
        saved = True
    finally:
        if not saved and all_st:
            print("[*] Saving partial extraction progress before exit...")
            _save_extraction_results(
                out_path,
                meta,
                cand,
                all_st,
                state,
                candidates_count,
                station_count,
                timings=metrics,
            )

    print_performance_summary(metrics)
    return res


def verify_ac_json(ac_id: Union[int, str]) -> Dict[str, Any]:
    """Loads an extracted AC JSON file and prints a verification audit report.

    Args:
        ac_id: Assembly Constituency number/ID.

    Returns:
        Verification report dictionary from verify_extraction_data.

    Raises:
        FileNotFoundError: If the AC JSON file does not exist.
    """
    ac_int = int(ac_id)
    json_path = os.path.join(get_ac_dir(ac_int), f"{ac_int:03d}.json")
    if not os.path.exists(json_path):
        raise FileNotFoundError(f"Extracted JSON not found at {json_path}")

    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    report = verify_extraction_data(data)
    print(f"\n=== VERIFICATION REPORT: AC{ac_int:03d} ({report['status']}) ===")
    print(f"Stations        : {report['actual_station_count']} / {report['expected_station_count']}")
    print(f"Missing sl_no   : {report['missing_sl_nos'][:10]}")
    print(f"Duplicate ps_no : {report['duplicate_ps_nos'][:10]}")
    print(f"Row math errors : {report['row_math_errors_count']}")
    for err in report["row_math_errors"][:5]:
        print(
            f"  - sl_no={err['sl_no']} ps_no={err['ps_no']}: "
            f"sum(v)={err['v_sum']} valid={err['actual_valid']} (exp {err['expected_valid']}), "
            f"total={err['actual_total']} (exp {err['expected_total']})"
        )
    print(f"Sequence issues : {report['sequence_anomalies_count']}")
    for anom in report["sequence_anomalies"][:5]:
        print(f"  - {anom}")
    print(f"Column sum match: {report['column_sum_matches']}")
    if not report["column_sum_matches"]:
        diffs = report["column_sum_diffs"]
        for cid, d in list(diffs.get("candidate_diffs", {}).items())[:5]:
            print(f"  - Candidate {cid}: actual={d['actual']} vs summary={d['expected']} (diff {d['diff']:+d})")
        for fld, d in diffs.get("field_diffs", {}).items():
            print(f"  - Field '{fld}': actual={d['actual']} vs summary={d['expected']} (diff {d['diff']:+d})")
    return report


def main():
    """Main CLI entrypoint for Form-20 extraction."""
    parser = argparse.ArgumentParser(
        description="Extract Form-20 polling station results using Gemini AI."
    )
    parser.add_argument("ac_id", help="Assembly Constituency Number (e.g. 128)")
    parser.add_argument(
        "--candidates-count",
        "--candidates",
        "-c",
        dest="candidates_count",
        type=int,
        default=None,
        help="Optional total number of contesting candidates in the constituency",
    )
    parser.add_argument(
        "--station-count",
        "--stations",
        "-s",
        dest="station_count",
        type=int,
        default=None,
        help="Optional total number of polling stations in the constituency",
    )
    parser.add_argument(
        "--force-download",
        action="store_true",
        help="Force re-downloading PDF even if it already exists locally",
    )
    parser.add_argument(
        "--pdf-path",
        default=None,
        help="Optional explicit path to the Form-20 PDF file on disk",
    )
    parser.add_argument(
        "--model",
        "-m",
        default=DEFAULT_MODEL,
        help="Gemini model to use (default: gemini-3.1-flash-lite). Aliases: latest, pro, lite, flash-latest, pro-latest, 3.8, 3.1, 2.5",
    )
    parser.add_argument(
        "--lite",
        action="store_true",
        help="Shortcut to use gemini-3.1-flash-lite",
    )
    parser.add_argument(
        "--latest",
        action="store_true",
        help="Shortcut to use gemini-3.8-flash",
    )
    parser.add_argument(
        "--pro",
        action="store_true",
        help="Shortcut to use gemini-2.5-pro for higher extraction accuracy",
    )
    parser.add_argument(
        "--chunk-size",
        type=int,
        default=None,
        help="Explicit polling stations count per extraction chunk (overrides auto chunk size)",
    )
    parser.add_argument(
        "--yes",
        "-y",
        action="store_true",
        help="Automatically confirm detected candidate and station counts without prompting",
    )
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Audit existing extracted JSON without calling Gemini API",
    )
    args = parser.parse_args()

    if args.verify_only:
        try:
            verify_ac_json(args.ac_id)
        except Exception as e:
            print(f"[ERROR] {e}")
        return

    resolved_model = resolve_model_name(
        model_arg=args.model,
        is_lite=args.lite,
        is_latest=args.latest,
        is_pro=args.pro,
    )

    try:
        path = get_pdf_path(
            args.ac_id,
            force=args.force_download,
            pdf_path=args.pdf_path,
        )
        extract_polling_data(
            path,
            args.ac_id,
            candidates_count=args.candidates_count,
            station_count=args.station_count,
            model=resolved_model,
            chunk_size=args.chunk_size,
            auto_confirm=args.yes,
        )
    except Exception as e:
        print(f"[ERROR] {e}")


if __name__ == "__main__":
    main()
