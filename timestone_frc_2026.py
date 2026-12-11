"""Timestone HAR 2026 (Harvengers: Doomsday) — Motor 1v1 / 2v2 en Neon Postgres."""

from __future__ import annotations

import argparse
import json
import math
import os
from datetime import datetime, timezone
from typing import Any

import numpy as np
import psycopg
from psycopg.rows import dict_row

THRONE_POINTS_1V1 = {
    "LVL2": 50.0,
    "LVL1": 20.0,
    "NONE": 0.0,
    "NVL3": 30.0,
    "NVL2": 20.0,
    "NVL1": 10.0,
}

THRONE_POINTS_2V2 = {
    "LVL2": 100.0,
    "LVL1": 50.0,
    "NONE": 0.0,
}


def _to_bool(v: Any) -> bool:
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        return v != 0
    return str(v or "").strip().upper() in {"SI", "SÍ", "TRUE", "1"}


def _to_num(v: Any, default: float = 0.0) -> float:
    try:
        val = float(v)
        return val if math.isfinite(val) else default
    except Exception:
        return default


def _solve_opr(
    matches: list[dict[str, Any]],
    team_ids: list[int],
    lam: float = 1.0,
) -> dict[int, tuple[float, float, float]]:
    if not matches or not team_ids:
        return {}
    n = len(team_ids)
    idx = {t: i for i, t in enumerate(team_ids)}
    ata = np.eye(n, dtype=float) * lam
    atb_own = np.zeros(n, dtype=float)
    atb_opp = np.zeros(n, dtype=float)

    for m in matches:
        for side_teams, own_s, opp_s in (
            (m["red"], m["red_score"], m["blue_score"]),
            (m["blue"], m["blue_score"], m["red_score"]),
        ):
            idxs = [idx[t] for t in side_teams if t in idx]
            if not idxs:
                continue
            for i in idxs:
                atb_own[i] += own_s
                atb_opp[i] += opp_s
                for j in idxs:
                    ata[i, j] += 1.0

    opr_vec = np.linalg.solve(ata, atb_own)
    dpr_vec = np.linalg.solve(ata, atb_opp)
    out: dict[int, tuple[float, float, float]] = {}
    for i, t in enumerate(team_ids):
        opr = round(float(opr_vec[i]), 2)
        dpr = round(float(dpr_vec[i]), 2)
        out[t] = (opr, dpr, round(opr - dpr, 2))
    return out


def run_timestone_frc(event_code: str, season: int = 2026) -> None:
    db_url = (os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or "").strip().strip("'\"")
    if not db_url:
        raise RuntimeError("Falta DATABASE_URL o POSTGRES_URL para conectar con Neon Postgres")

    event_clean = event_code.strip().upper()
    with psycopg.connect(db_url, row_factory=dict_row) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                ALTER TABLE timestone_match_sims
                  ADD COLUMN IF NOT EXISTS red3 INTEGER NOT NULL DEFAULT 0,
                  ADD COLUMN IF NOT EXISTS blue3 INTEGER NOT NULL DEFAULT 0
                """
            )
            cur.execute(
                """
                SELECT match_number, team_number, alliance, start_pos, robot_status,
                       auto_pts, teleop_pts, foul_pts, net_pts, metrics
                FROM match_scouting
                WHERE program = 'FRC' AND season = %s AND event_code = %s
                ORDER BY match_number ASC, id ASC
                """,
                (season, event_clean),
            )
            rows = cur.fetchall()

        if not rows:
            print(f"[Timestone HAR 2026] Sin registros en match_scouting para {event_clean} ({season}).")
            return

        by_match: dict[int, dict[str, list[dict[str, Any]]]] = {}
        by_team: dict[int, list[dict[str, Any]]] = {}

        for r in rows:
            mnum = int(r["match_number"] or 0)
            team = int(r["team_number"] or 0)
            if mnum <= 0 or team <= 0:
                continue
            raw_metrics = r["metrics"] if isinstance(r["metrics"], dict) else json.loads(r["metrics"] or "{}")
            alliance_raw = str(r["alliance"] or "AZUL").strip().upper()
            side = "ROJO" if alliance_raw in {"ROJO", "ROJA", "RED"} else "AZUL"

            throne_lvl = str(raw_metrics.get("throneLevel") or raw_metrics.get("endgameLevel") or "NONE").strip().upper()
            coop_climb = _to_bool(raw_metrics.get("throneCoopClimb"))
            if coop_climb and throne_lvl in THRONE_POINTS_2V2:
                end_pts = THRONE_POINTS_2V2[throne_lvl]
            else:
                end_pts = THRONE_POINTS_1V1.get(throne_lvl, 0.0)

            auto_pts = _to_num(r["auto_pts"], 0.0)
            tele_total = _to_num(r["teleop_pts"], 0.0)
            tele_only = max(0.0, tele_total - end_pts)
            foul_pts = _to_num(r.get("foul_pts"), 0.0)
            net_pts = _to_num(r.get("net_pts"), max(0.0, auto_pts + tele_total - foul_pts))

            rec = {
                "match": mnum,
                "team": team,
                "side": side,
                "preload": str(raw_metrics.get("preload") or r["start_pos"] or "NONE").strip().upper(),
                "status": str(r["robot_status"] or "100% Operativo"),
                "auto_pts": auto_pts,
                "tele_only": tele_only,
                "tele_total": tele_total,
                "end_pts": end_pts,
                "foul_pts": foul_pts,
                "net_pts": net_pts,
                "discs_total": (
                    _to_num(raw_metrics.get("autoDiscsLvl1"), 0.0)
                    + _to_num(raw_metrics.get("autoDiscsLvl2"), 0.0)
                    + _to_num(raw_metrics.get("teleDiscsLvl1"), 0.0)
                    + _to_num(raw_metrics.get("teleDiscsLvl2"), 0.0)
                ),
                "double_pts": _to_bool(raw_metrics.get("doublePointsTriggered")),
            }
            by_match.setdefault(mnum, {"ROJO": [], "AZUL": []})[side].append(rec)
            by_team.setdefault(team, []).append(rec)

        reconstructed_matches: list[dict[str, Any]] = []
        for mnum in sorted(by_match.keys()):
            sides = by_match[mnum]
            red_recs = sides["ROJO"]
            blue_recs = sides["AZUL"]
            red_teams = list(dict.fromkeys(r["team"] for r in red_recs))[:3]
            blue_teams = list(dict.fromkeys(r["team"] for r in blue_recs))[:3]

            def _sum_side(recs: list[dict[str, Any]]) -> float:
                per_team: dict[int, list[float]] = {}
                for rec in recs:
                    per_team.setdefault(rec["team"], []).append(rec["auto_pts"] + rec["tele_total"])
                return sum(float(np.median(vals)) for vals in per_team.values())

            reconstructed_matches.append(
                {
                    "match": mnum,
                    "red": red_teams,
                    "blue": blue_teams,
                    "red_score": _sum_side(red_recs),
                    "blue_score": _sum_side(blue_recs),
                }
            )

        all_teams = sorted(by_team.keys())
        opr_map = _solve_opr(
            [m for m in reconstructed_matches if len(m["red"]) >= 1 and len(m["blue"]) >= 1],
            all_teams,
        )

        team_rows: list[dict[str, Any]] = []
        for t in all_teams:
            recs = by_team[t]
            n_m = len(recs)
            auto_est = float(np.mean([r["auto_pts"] for r in recs]))
            tele_est = float(np.mean([r["tele_only"] for r in recs]))
            end_est = float(np.mean([r["end_pts"] for r in recs]))
            fouls_est = float(np.mean([r["foul_pts"] for r in recs]))
            epa = round(float(np.mean([r["net_pts"] for r in recs])), 2)
            opr, dpr, ccwm = opr_map.get(t, (epa, 0.0, epa))
            op_count = sum(1 for r in recs if "100%" in r["status"] or "Operativo" in r["status"])
            rel = round((op_count / max(1, n_m)) * 100.0, 1)

            preload_counts: dict[str, int] = {}
            for r in recs:
                p = r["preload"] or "NONE"
                preload_counts[p] = preload_counts.get(p, 0) + 1
            pos_est = max(preload_counts.items(), key=lambda kv: kv[1])[0] if preload_counts else "NONE"

            team_rows.append(
                {
                    "team": t,
                    "matches": n_m,
                    "epa": epa,
                    "auto_est": round(auto_est, 2),
                    "tele_est": round(tele_est, 2),
                    "end_est": round(end_est, 2),
                    "fouls_est": round(fouls_est, 2),
                    "discs_avg": round(float(np.mean([r["discs_total"] for r in recs])), 1),
                    "can_double": any(r["discs_total"] >= 3 or r["double_pts"] for r in recs),
                    "rel": rel,
                    "pos_est": pos_est,
                    "opr": opr,
                    "dpr": dpr,
                    "ccwm": ccwm,
                }
            )

        team_rows.sort(key=lambda x: (-x["epa"], -x["opr"], x["team"]))
        off_order = {r["team"]: i + 1 for i, r in enumerate(sorted(team_rows, key=lambda x: (-x["opr"], x["team"])))}
        def_order = {r["team"]: i + 1 for i, r in enumerate(sorted(team_rows, key=lambda x: (x["dpr"], x["team"])))}
        epa_by_team = {r["team"]: r["epa"] for r in team_rows}

        now_ts = datetime.now(timezone.utc)
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM timestone_rankings WHERE program = 'FRC' AND season = %s AND event_code = %s",
                    (season, event_clean),
                )
                cur.execute(
                    "DELETE FROM timestone_match_sims WHERE program = 'FRC' AND season = %s AND event_code = %s",
                    (season, event_clean),
                )

                for rank_i, r in enumerate(team_rows, start=1):
                    rk_off = off_order[r["team"]]
                    rk_def = def_order[r["team"]]
                    cur.execute(
                        """
                        INSERT INTO timestone_rankings (
                          program, season, event_code, team_number, rank_epa, team_name, matches,
                          epa, epa_operational, score_est, auto_est, tele_est, end_est,
                          fouls_est, tips_est, can_top_nectar, flores_top, piezas_flor,
                          reliability_pct, excluded_old_failures, pos_estimada,
                          opr, dpr, ccwm, rank_off, rank_def, rank_comb_avg, updated_at
                        ) VALUES (
                          'FRC', %s, %s, %s, %s, '', %s,
                          %s, %s, %s, %s, %s, %s,
                          %s, 0, %s, 0, %s,
                          %s, 0, %s,
                          %s, %s, %s, %s, %s, %s, %s
                        )
                        """,
                        (
                            season,
                            event_clean,
                            r["team"],
                            rank_i,
                            r["matches"],
                            r["epa"],
                            r["epa"],
                            r["epa"],
                            r["auto_est"],
                            r["tele_est"],
                            r["end_est"],
                            r["fouls_est"],
                            r["can_double"],
                            r["discs_avg"],
                            r["rel"],
                            r["pos_est"],
                            r["opr"],
                            r["dpr"],
                            r["ccwm"],
                            rk_off,
                            rk_def,
                            round((rk_off + rk_def) / 2.0, 1),
                            now_ts,
                        ),
                    )

                for m in reconstructed_matches:
                    reds = (m["red"] + [0, 0, 0])[:3]
                    blues = (m["blue"] + [0, 0, 0])[:3]
                    red_est = round(sum(epa_by_team.get(t, 0.0) for t in reds if t > 0), 1)
                    blue_est = round(sum(epa_by_team.get(t, 0.0) for t in blues if t > 0), 1)
                    diff = red_est - blue_est
                    red_win = round(100.0 / (1.0 + math.exp(-diff / 18.0)), 1)
                    blue_win = round(100.0 - red_win, 1)
                    ganador = "ROJO" if m["red_score"] > m["blue_score"] else "AZUL" if m["blue_score"] > m["red_score"] else "EMPATE"

                    cur.execute(
                        """
                        INSERT INTO timestone_match_sims (
                          program, season, event_code, match_level, match_number, jugado,
                          red1, red2, red3, blue1, blue2, blue3,
                          red_est, blue_est, red_win_pct, blue_win_pct, tie_pct, ganador_est,
                          red_flores_tap, blue_flores_tap, red_auto_conflict, blue_auto_conflict,
                          red_rps_est, blue_rps_est, red_real, blue_real, updated_at
                        ) VALUES (
                          'FRC', %s, %s, 'Quals', %s, TRUE,
                          %s, %s, %s, %s, %s, %s,
                          %s, %s, %s, %s, 0, %s,
                          0, 0, FALSE, FALSE,
                          0, 0, %s, %s, %s
                        )
                        """,
                        (
                            season,
                            event_clean,
                            m["match"],
                            reds[0],
                            reds[1],
                            reds[2],
                            blues[0],
                            blues[1],
                            blues[2],
                            red_est,
                            blue_est,
                            red_win,
                            blue_win,
                            ganador,
                            m["red_score"],
                            m["blue_score"],
                            now_ts,
                        ),
                    )
            conn.commit()

        print(f"[Timestone HAR 2026] {event_clean}: {len(team_rows)} equipos y {len(reconstructed_matches)} matches guardados en Neon.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Timestone HAR 2026 — Harvengers: Doomsday (datos locales Neon)")
    parser.add_argument("--event", required=True, help="Código de evento (ej. HAR2026)")
    parser.add_argument("--season", type=int, default=2026, help="Temporada (default 2026)")
    args = parser.parse_args()
    run_timestone_frc(args.event, args.season)
