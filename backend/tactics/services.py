from teams.models import Position

LINE_Y = {
    "goalkeeper": 0.05,
    "defender": 0.25,
    "midfielder": 0.55,
    "forward": 0.85,
}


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
    """Validate a 'D-M-F' formation string against the lineup's format. Returns [d, m, f]."""
    try:
        parts = [int(p) for p in formation.split("-")]
    except ValueError as exc:
        raise ValueError("formation must be hyphen-separated integers, e.g. '2-3-1'") from exc
    if len(parts) != 3:
        raise ValueError("formation must have exactly three parts: defense-midfield-forward")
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

    defense, midfield, forward = parse_formation(formation, format_count)
    lines = [
        ("goalkeeper", 1),
        ("defender", defense),
        ("midfielder", midfield),
        ("forward", forward),
    ]

    position_by_code = {p.code: p for p in Position.objects.all()}

    slots = []
    for group, count in lines:
        if count == 0:
            continue
        codes = ["GK"] if group == "goalkeeper" else _line_positions(group, count)
        y = LINE_Y[group]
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
