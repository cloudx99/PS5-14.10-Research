# 🎮 PS5 14.22 WebKit Research — Partnership Overview

**Lane:** 14.22 (own console · offline · never-update) · **Date:** 2026-12-01
**Purpose:** trade / collaboration inquiry · **Classification:** public-safe overview (specifics shared privately under mutual verification)

---

## 🏆 Where We Are

We run a disciplined, device-confirmed research lane on **PS5 firmware 14.22** WebKit. Everything below is **graded evidence**, not speculation:

| Milestone | Status | Grade |
|---|---|---|
| **Module-range pointer disclosure** (userland, no write needed) | ✅ achieved | **device-confirmed**, cross-boot reproducible |
| **Novel address-disclosure axis** (a side-channel class not in the public literature) | ✅ achieved | **device-confirmed**, self-test exact |
| **14.22 kernel map** (independently re-derived, byte-verified) | 🔬 complete | binary-grounded, mutually cross-checked |
| **Write primitive → code execution** | 🧱 in progress | the active frontier |
| **Kernel R/W → full chain** | 🧱 the wall | same wall every lane hits |

**Honest position:** we have a reliable **read/disclosure foothold** and a verified kernel map. We are **not** claiming a full jailbreak — the kernel-R/W wall is real and shared across the community. We trade from a position of **verified capability**, not hype.

---

## 🛡️ How We Work (why we're a trustworthy partner)

- **Builder → independent reviewer loop** — every probe is audited by a separate deep-reasoning model *before* it touches hardware. Nothing reaches the device on a hunch.
- **Evidence tiers** — every claim is tagged `device-confirmed / source-read / unverified`, with file:line citations. We retract publicly and append-only when wrong.
- **Off-device first** — the device *confirms*, never *discovers by crash*. We don't burn hardware on guesses.
- **~416 ledger findings**, append-only, with a maintained dead-end registry (we won't waste your time on paths already killed).
- **Firmware firewall** — cross-version claims are quarantined and re-validated; we don't blind-transfer offsets between firmwares.

> We've already done **mutual byte-verification** with another lane on the 14.22 kernel — our map checks out against an independent copy of the same image. We verify, and we're verifiable.

---

## 🤝 What We Bring to a Trade

*(high-level — exact artifacts shared privately after mutual verification)*

- 🧩 **A clean, reproducible module-range read primitive** on 14.22 (userland, no write required).
- 🧭 **A novel address-disclosure axis** — a side-channel class that works where conventional co-location addrof is dead. Device-confirmed, with a self-validating oracle.
- 🗺️ **A byte-verified 14.22 kernel map** — independent re-derivation, cross-checked.
- 🧱 **A maintained dead-end registry** — save yourself months of already-killed paths (we'll share the *categories*, verify the *specifics* together).
- ⚙️ **A rigorous verification partner** — we can independently re-derive your claims, and you can ours.

---

## 🎯 What We're Looking For

- ✍️ **A self-contained write entry** (UAF reclaim / type-confusion class) that doesn't depend on fragile heap adjacency.
- 🚪 **A kernel-R/W path** — novel bug classes, not exhausted known-CVE triage (the FreeBSD-11 fork well is dry).
- 🔬 **Dynamic verification capability** — a rehost / instrumented environment to measure uncertain kernel claims safely.
- 🧠 **Serious lanes only** — graded evidence, mutual verification, no blind-offset swaps.

---

## 🔒 Trade Terms

1. **Mutual verification first** — we exchange *graded summaries*, then verify each other's claims before sharing specifics.
2. **No blind offsets** — firmware-specific constants are re-derived, never trusted cross-version.
3. **Append-only honesty** — retractions are public; a wrong claim is corrected, not buried.
4. **Own-hardware research only** — we don't target devices we don't own, and we expect the same.
5. **Specifics stay private** — this overview is the handshake; the crown jewels trade one-on-one.

---

## 📬 Contact

If you have a **verified write entry**, a **kernel-R/W lead**, or a **dynamic rehost** — and you want a disciplined partner with a device-confirmed 14.22 read foothold + a novel addrof axis + a byte-verified kernel map — let's talk.

**Bring graded evidence. We'll bring ours.**

— the 14.22 lane