from teams.models import Position

GOALKEEPER_Y = 0.05
DEFENDER_Y = 0.25
FORWARD_Y = 0.85

MIN_FORMATION_ROWS = 1
MAX_FORMATION_ROWS = 5


def _row_y(index: int, total: int) -> float:
    """Evenly spaces outfield row `index` (0 = nearest goal, total-1 = furthest
    forward) between the defender and forward lines. Reproduces today's fixed
    midfielder Y (0.55) exactly when total == 3, so existing 3-row formations
    look identical to before."""
    if total == 1:
        return FORWARD_Y
    return DEFENDER_Y + (FORWARD_Y - DEFENDER_Y) * index / (total - 1)


def _row_group(index: int, total: int) -> str:
    """Position.Group only has goalkeeper/defender/midfielder/forward -- there's
    no separate code for a defensive vs. attacking midfield row, so every
    interior row reuses "midfielder" and rows are told apart by height alone."""
    if index == 0:
        return "defender"
    if index == total - 1:
        return "forward"
    return "midfielder"


def _line_positions(group: str, count: int) -> list[str]:
    if group == "defender":
        if count == 1:
            return ["CB"]
        if count == 2:
            return ["LB", "RB"]
        if count == 3:
            return ["LB", "CB", "RB"]
        return ["LB"] + ["CB"] * (count - 2) + ["RB"]
    if group == "midfielder":
        return ["CM"] * count
    if group == "forward":
        if count == 1:
            return ["ST"]
        if count == 2:
            return ["LW", "RW"]
        if count == 3:
            return ["LW", "ST", "RW"]
        return ["LW"] + ["ST"] * (count - 2) + ["RW"]
    raise ValueError(f"Unknown line group: {group}")


def parse_formation(formation: str, format_count: int) -> list[int]:
    """Validate a hyphen-separated formation string (front-to-back row counts,
    excluding the goalkeeper) against the lineup's format. Returns the rows."""
    try:
        parts = [int(p) for p in formation.split("-")]
    except ValueError as exc:
        raise ValueError("formation must be hyphen-separated integers, e.g. '2-3-1'") from exc
    if not (MIN_FORMATION_ROWS <= len(parts) <= MAX_FORMATION_ROWS):
        raise ValueError(
            f"formation must have {MIN_FORMATION_ROWS} to {MAX_FORMATION_ROWS} "
            "hyphen-separated rows, e.g. '2-3-1' or '3-1-2-1-2'"
        )
    if any(p < 0 for p in parts):
        raise ValueError("formation parts must be zero or positive")
    if sum(parts) + 1 != format_count:
        raise ValueError(
            f"formation '{formation}' plus the goalkeeper must add up to {format_count}"
        )
    return parts


def seed_lineup_slots(lineup, formation: str) -> None:
    """Create lineup.format starter slots, seeded from the formation if given."""
    from .models import LineupSlot

    format_count = lineup.format

    if not formation:
        # No seed -- format_count empty starter slots for the coach to place by hand.
        LineupSlot.objects.bulk_create(
            [
                LineupSlot(lineup=lineup, x=0.5, y=0.1 + 0.8 * i / max(format_count - 1, 1))
                for i in range(format_count)
            ]
        )
        return

    rows = parse_formation(formation, format_count)
    total_rows = len(rows)
    position_by_code = {p.code: p for p in Position.objects.all()}

    slots = [
        LineupSlot(
            lineup=lineup,
            position=position_by_code.get("GK"),
            x=0.5,
            y=GOALKEEPER_Y,
            role=LineupSlot.Role.STARTER,
        )
    ]
    for index, count in enumerate(rows):
        if count == 0:
            continue
        codes = _line_positions(_row_group(index, total_rows), count)
        y = _row_y(index, total_rows)
        for i, code in enumerate(codes):
            x = 0.5 if count == 1 else 0.15 + 0.7 * i / (count - 1)
            slots.append(
                LineupSlot(
                    lineup=lineup,
                    position=position_by_code.get(code),
                    x=x,
                    y=y,
                    role=LineupSlot.Role.STARTER,
                )
            )
    LineupSlot.objects.bulk_create(slots)
