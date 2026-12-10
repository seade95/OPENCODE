# UTME Validation Implementation Checklist

## Files to Modify
1. `js/k12.js` - `saveUTMEScores()` function + input event listeners
2. `css/style.css` - `.ev-utme-input.invalid` styles

## Implementation Steps

### Step 1: Modify `saveUTMEScores()` in js/k12.js
- [ ] Add validation loop checking each input value
- [ ] Set `.ev-utme-input.invalid` class on bad inputs
- [ ] Compute total only from valid scores
- [ ] Show error toast if any invalid
- [ ] Return early if validation fails
- [ ] Cap total at 400 OR reject if > 400 (choose one approach)
- [ ] Show success toast with total/400
- [ ] Update `utme-total-{studentId}` element

### Step 2: Add CSS Rules in css/style.css
- [ ] `.ev-utme-input.invalid { border-color: #ef4444; box-shadow: 0 0 0 2px rgba(239,68,68,0.1); }`
- [ ] `.ev-utme-input:focus.invalid { border-color: #dc2626; box-shadow: 0 0 0 2px rgba(220,38,38,0.2); }`

### Step 3: Add Input Event Listeners
- [ ] After modal opens (in `startUTMEMock()`), add listeners to reset invalid styling
- [ ] On input event: if input had `.invalid` class, check if new value is valid (0-100 number)
- [ ] If valid, remove `.invalid` class and reset inline styles
- [ ] If still invalid, keep `.invalid` class

### Step 4: Verify Test Suite
- [ ] Run `node tests/run-all.js` → 808 tests, 0 failures
- [ ] No syntax errors: `node --check js/k12.js`

### Step 5: Manual Testing
- [ ] Open student portal as SSS 3 student
- [ ] Click "Take UTME Mock" → modal opens
- [ ] Enter valid scores (e.g., 80, 70, 65, 75) → click Submit → toast shows success with total/400
- [ ] Enter invalid score (e.g., 120 for one subject) → border turns red → toast shows error
- [ ] Enter mixed (one valid, one invalid) → only invalid gets red border, save blocked
- [ ] After error, correct the invalid input → border reverts, user can then submit
- [ ] Enter total that exceeds 400 (e.g., all 100s = 400, that's OK; 101+100+100+100 = 401, should cap or reject)

### Step 6: Commit
- [ ] `git add js/k12.js css/style.css`
- [ ] `git commit -m "feat: add UTME score validation with visual feedback"`
- [ ] `git push origin feat/jamb-utme-mock-clean-slate`
- [ ] Create PR #23 (or increment from existing)

### Step 7: Documentation
- [ ] Update `EXAM_SYSTEM_ANALYSIS.md` with validation note
- [ ] Add checklist item to `STATUS_REPORT.md` (if still needed)

## Rollback Plan
If validation causes issues:
1. `git reset --hard origin/main` to undo
2. Or commit a revert: `git revert <commit-hash>`
3. The CSS and JS changes are isolated; no other modules depend on the validation logic

## Success Criteria
- [ ] Invalid subject scores (outside 0-100) trigger red border + error toast
- [ ] Non-numeric inputs (e.g., "abc") trigger red border + error toast
- [ ] Valid scores (0-100 each) allow submission; total displayed/400
- [ ] Total > 400 is capped at 400 (forgiving) OR submission rejected (strict) — choose one
- [ ] After fixing invalid input, border reverts to normal and user can submit
- [ ] All 808 existing tests still pass
- [ ] No console errors in browser dev tools
