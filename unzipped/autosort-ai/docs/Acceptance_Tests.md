# AutoSort AI — Acceptance Tests

All 6 acceptance criteria from the specification, with test locations and expected outcomes.

---

## AT-1: Single-photo slot filling

**Scenario**: Upload 60 images with a template of 60 single-photo slots.

**Expected**:
- At most one photo is assigned per slot
- Photos with confidence < 90% appear in sidebar, not in any slot

**Test file**: `tests/unit/aiCascade.test.ts` → `"Acceptance 1"`

**Manual verification**:
1. Start demo mode on Dashboard
2. Confirm each slot card shows maximum 1 image
3. Confirm sidebar contains all photos below the threshold badge

---

## AT-2: Replacement rule (≥ 1.0 percentage point)

**Scenario**: Slot has occupant at 91.00%. New candidate scores 92.00%.

**Expected**:
- New candidate (92.00%) is assigned to the slot
- Former occupant (91.00%) moves to sidebar

**Test file**: `tests/unit/aiCascade.test.ts` → `"Acceptance 2"`

**Edge case**: Candidate at 91.99% does NOT replace occupant at 91.00% (diff = 0.99 < 1.0).

---

## AT-3: Tie-breaking

**Scenario**: Two photos compete for same slot with scores 92.51% and 92.00%.

**Expected**:
- 92.51% is assigned
- 92.00% goes to sidebar
- No quality-based tiebreaks applied

**Test file**: `tests/unit/aiCascade.test.ts` → `"Acceptance 3"`

---

## AT-4: Duplicate cluster

**Scenario**: 3 images have pHash Hamming distance ≤ 5 (duplicate cluster).

**Expected**:
- Exactly 1 photo assigned (highest quality_score; tie → highest confidence)
- Other 2 photos go to sidebar
- Original files are NOT deleted from storage

**Test file**: `tests/unit/aiCascade.test.ts` → `"Acceptance 4"`

---

## AT-5: Gemini Selective enhancement

**Scenario**: Selective mode active, cap = 14.

**Expected**:
- Only photos where `confidence_pct < slot.threshold_pct` OR `quality_score < 0.6` are enhanced
- Total enhanced ≤ 14 (cap enforced)
- Photos already above threshold and quality are NOT enhanced
- Enhancement happens after classification, before export
- If enhancement fails: graceful fallback to Off mode with user notification

**Test file**: `tests/unit/aiCascade.test.ts` → `"Acceptance 5"`

---

## AT-6: Export ZIP correctness

**Scenario**: Export batch with prefix "Tesla_Model_3".

**Expected ZIP contents**:
```
Tesla_Model_3_01.jpg   ← slot 1 assigned photo
Tesla_Model_3_02.jpg   ← slot 2 assigned photo
...
Tesla_Model_3_12.jpg   ← slot 12 assigned photo
manifest.json
```

**Expected**:
- Sidebar photos are NOT in the ZIP
- Filename pattern: `{prefix}_{slotIndex:02d}.jpg` (1-based, zero-padded)
- `manifest.json` contains all fields per spec: job_id, prefix, template_id, exported_at, files[]
- ZIP download URL is a signed URL with 1-hour expiry

**Test file**: `tests/unit/aiCascade.test.ts` → `"Acceptance 6"`

---

## Running all acceptance tests

```bash
# Unit tests (covers all 6 ATs)
npm test

# With verbose output
npm test -- --verbose

# Coverage
npm run test:coverage
```

---

## Manual E2E scenario

1. Register garage with Gemini API key
2. Upload folder of 20 car images via Dashboard
3. Wait for pipeline to complete (status: Done)
4. Verify: grid shows assigned slots, sidebar shows unmatched photos
5. Drag a sidebar photo to an empty slot → feedback modal appears
6. Click "Accepteer alle ≥ 90%" → all high-confidence sidebar photos auto-assigned
7. Use Undo (Ctrl+Z) → last assignment reverted
8. Set prefix "BMW_330d", click "Download als ZIP"
9. Verify ZIP: photos named BMW_330d_01.jpg…, manifest.json present, no sidebar photos
10. Open Gouden Set page → reorder slots by drag handle, adjust threshold, save → JSON snapshot exported
11. Open Analyse page → verify per-slot stats table populated, export trainingsset works
