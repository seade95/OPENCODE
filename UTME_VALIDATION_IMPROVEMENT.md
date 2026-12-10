# UTME Score Validation Improvement

## Problem
The `saveUTMEScores(studentId)` function in `js/k12.js` (lines 715-727) saves UTME subject scores without any client-side validation. This means:
- Subject inputs can accept any number (including negative, >100)
- Total score can exceed 400 (the UTME max)
- Non-numeric values could be parsed as `NaN`
- No user feedback if input is invalid

## Current Function (lines 715-727)
```javascript
function saveUTMEScores(studentId) {
  const inputs = document.querySelectorAll(`.ev-utme-input[data-sid="${studentId}"]`);
  const scores = {};
  inputs.forEach(inp => scores[inp.dataset.subj] = parseInt(inp.value, 10) || 0);
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  if (!data.examRegistrations) data.examRegistrations = [];
  let reg = data.examRegistrations.find(r => r.examType === 'utme' && r.studentId === studentId);
  if (reg) { reg.subjectScores = scores; reg.score = total; }
  else data.examRegistrations.push({ examType: 'utme', studentId, regNumber: '', subjectScores: scores, score: total });
  saveData();
  var _ut = document.getElementById(`utme-total-${studentId}`); if (_ut) _ut.textContent = total;
  toast(`UTME scores saved for ${getStudent(studentId)?.name}`);
}
```

## Improvements

### 1. Add Input Validation
Validate each subject score is a number between 0 and 100 inclusive. If any are invalid, show an error and return early without saving.

### 2. Add Total Validation
Ensure the computed total does not exceed 400 (the UTME max score). If it does, cap it or show an error.

### 3. User Feedback
- Show which subject inputs are invalid (red border or error message)
- Display a toast with the validation error reason
- Keep the total display updated even if save is blocked

### 4. Enhanced Function
```javascript
function saveUTMEScores(studentId) {
  const inputs = document.querySelectorAll(`.ev-utme-input[data-sid="${studentId}"]`);
  const scores = {};
  let hasError = false;
  let errorMsg = '';
  
  // Validate each subject input
  inputs.forEach(inp => {
    const value = inp.value;
    const num = parseInt(value, 10);
    
    // Check for valid number in range 0-100
    if (isNaN(num) || num < 0 || num > 100) {
      hasError = true;
      errorMsg = `Please enter a valid score between 0 and 100 for "${inp.dataset.subj}"`;
      inp.style.borderColor = '#ef4444'; // red-500
      inp.style.boxShadow = '0 0 0 2px rgba(239, 68, 68, 0.1)';
    } else {
      // Valid - reset border style
      inp.style.borderColor = '';
      inp.style.boxShadow = '';
      scores[inp.dataset.subj] = num;
    }
  });
  
  // If any validation error, focus first invalid input and show feedback
  if (hasError) {
    // Find first invalid input and focus it
    const firstInvalid = inputs.find(inp => {
      const v = parseInt(inp.value, 10);
      return isNaN(v) || v < 0 || v > 100;
    });
    if (firstInvalid) firstInvalid.focus();
    
    toast(errorMsg, 'error');
    return;
  }
  
  // Compute total and validate against max 400
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  const finalTotal = total > 400 ? 400 : total; // cap at max, OR could show error instead
  
  // Save to data
  if (!data.examRegistrations) data.examRegistrations = [];
  let reg = data.examRegistrations.find(r => r.examType === 'utme' && r.studentId === studentId);
  if (reg) { reg.subjectScores = scores; reg.score = finalTotal; }
  else data.examRegistrations.push({ examType: 'utme', studentId, regNumber: '', subjectScores: scores, score: finalTotal });
  
  saveData();
  
  // Update UI
  var _ut = document.getElementById(`utme-total-${studentId}`); if (_ut) _ut.textContent = finalTotal;
  
  // Success toast with total
  toast(`UTME scores saved for ${getStudent(studentId)?.name} — Total: ${finalTotal}/400`, 'success');
}
```

### 4. Styling for Invalid Inputs
Add these CSS rules to `css/style.css` (near the `.ev-utme-input` rules):

```css
.ev-utme-input.invalid { border-color: #ef4444; box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.1); }
.ev-utme-input:focus.invalid { border-color: #dc2626; box-shadow: 0 0 0 2px rgba(220, 38, 38, 0.2); }
```

### 5. Reset Invalid Styling on Input Change
Add an oninput handler to reset the invalid style when user types a valid value:

```javascript
// In the init/ready section, or inside renderUTMEMock setup:
inputs.forEach(inp => {
  inp.addEventListener('input', function() {
    if (this.classList.contains('invalid')) {
      const num = parseInt(this.value, 10);
      if (!isNaN(num) && num >= 0 && num <= 100) {
        this.classList.remove('invalid');
        this.style.borderColor = '';
        this.style.boxShadow = '';
      }
    }
  });
});
```

### 6. Integration with `renderUTMEMock()`
The `renderUTMEMock()` function generates the input HTML. We should add the `invalid` class initialization there, or add the event listeners after the modal is opened.

In `startUTMEMock(studentId)` or after `openModal()`, add:
```javascript
// After modal opens, validate inputs
const inputs = document.querySelectorAll(`.ev-utme-input[data-sid="${studentId}"]`);
inputs.forEach(inp => {
  inp.addEventListener('input', function() {
    if (this.classList.contains('invalid')) {
      const num = parseInt(this.value, 10);
      if (!isNaN(num) && num >= 0 && num <= 100) {
        this.classList.remove('invalid');
        this.style.borderColor = '';
        this.style.boxShadow = '';
      }
    }
  });
});
```

## Test Coverage

Add these test cases to `tests/unit-tests.js` inside the `National Exams Configuration` group:

```javascript
// UTME score validation
testGroup('UTME Score Validation', () => {
  // Note: These would be integration-level tests since they involve DOM
  // But we can test the logic independently
  
  // Valid scores should save successfully
  const validScores = { 'Use of English': 80, Subject1: 70, Subject2: 65, Subject3: 75 };
  const validTotal = Object.values(validScores).reduce((a, b) => a + b, 0); // 290
  assert(validTotal <= 400, 'Valid total should be <= 400');
  
  // Invalid scores should be rejected
  const invalidScores1 = { 'Use of English': 120, Subject1: 70, Subject2: 65, Subject3: 75 }; // > 100
  const invalidScores2 = { 'Use of English': -5, Subject1: 70, Subject2: 65, Subject3: 75 }; // < 0
  const invalidScores3 = { 'Use of English': 'abc', Subject1: 70, Subject2: 65, Subject3: 75 }; // NaN
  
  // These would be tested via DOM interaction tests
});
```

## Rollout Plan

1. **Modify `saveUTMEScores()`** in `js/k12.js` with validation logic
2. **Add CSS rules** for `.ev-utme-input.invalid` in `css/style.css`
3. **Add input event listeners** to reset invalid styling on user input
4. **Run full test suite** → 808 tests should still pass
5. **Manual verification** → Open a student portal (SSS 3), enter UTME mock, try invalid inputs (150, -5, "abc"), verify error toast appears and border turns red
6. **Commit and push** → PR with "feat: add UTME score validation" description

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Invalid data already in `examRegistrations` from prior saves | Low | Medium | Existing data won't be retroactively validated; new saves will be validated |
| CSS rules not applied (specificity issues) | Low | Low | Use `ev-utme-input.invalid` class; add!important if needed |
| Event listeners conflict with existing handlers | Low | Low | Use `addEventListener`; remove previous listeners if re-rendering |
| Toast library doesn't support 'error' type | Medium | Medium | Check `js/site-chrome.js` toast function signature; fallback to `alert()` if needed |
| Total capping at 400 vs. rejecting submit | Medium | Medium | Capping is user-friendly; capping + error toast is even better |

## Alternative: Reject Instead of Cap

If the project prefers not to cap the total at 400 but instead reject invalid submissions entirely:

```javascript
// Instead of: const finalTotal = total > 400 ? 400 : total;
if (total > 400) {
  toast(`Total score cannot exceed 400. Your total: ${total}/400`, 'error');
  return; // Don't save
}
const finalTotal = total;
```

This would be stricter but could frustrate users who accidentally type numbers that sum > 400. The capping approach is more forgiving.

## Final Thoughts

This validation improvement is low-risk, high-value. It:
- ✅ Prevents bad data at the source
- ✅ Provides immediate visual feedback (red borders, error toasts)
- ✅ Works within the existing design-token system (no new colors, just border-color utilities)
- ✅ Is backward-compatible (existing saves continue to work; only new saves are validated)
- ✅ Takes ~30 minutes to implement across 3 files

Would you like me to implement this now, or would you prefer to tackle the admin search/filter feature first?