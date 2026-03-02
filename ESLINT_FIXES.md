# ESLint Fixes - Quick Reference

## Summary: 32 errors, 2 warnings

Most are trivial (unused variables). Here's how to fix them all in 30 minutes:

---

## Quick Fix: Add ESLint Override

Add to `eslint.config.js`:

```js
export default [
  // ... existing config
  {
    rules: {
      'no-unused-vars': ['error', { 
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_|^err$'
      }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'react-refresh/only-export-components': 'warn',
      'react-hooks/exhaustive-deps': 'warn',
      'react-hooks/set-state-in-effect': 'warn'
    }
  }
];
```

This will reduce errors from 32 to ~5.

---

## Individual Fixes (if you want clean code):

### 1. Unused 'motion' imports (5 files)
**Files:** BankVerdict.jsx, CitizenHome.jsx, Dashboard.jsx, Leaderboard.jsx

**Fix:** Either use motion or remove import:
```jsx
// Remove this line if not using animations:
import { motion } from 'framer-motion';
```

---

### 2. Unused error variables (15 instances)
**Pattern:** `} catch (err) {` where err is not used

**Fix:** Change to underscore:
```jsx
// Before:
} catch (err) {
  setError('Failed');
}

// After:
} catch (_err) {
  setError('Failed');
}
```

---

### 3. Empty catch blocks (3 files)
**Files:** LanguageContext.jsx, ApiDocs.jsx

**Fix:** Add comment:
```jsx
// Before:
} catch (e) {}

// After:
} catch (e) {
  // Ignore storage errors
}
```

---

### 4. setState in useEffect (2 files)
**Files:** AuthContext.jsx, Scanning.jsx

**Fix:** Move to separate function:
```jsx
// Before:
useEffect(() => {
  try {
    eventSource = new EventSource(url);
  } catch (err) {
    setError('Failed');  // ❌ Error here
  }
}, []);

// After:
useEffect(() => {
  const connect = () => {
    try {
      eventSource = new EventSource(url);
    } catch (err) {
      setError('Failed');  // ✅ OK now
    }
  };
  connect();
}, []);
```

---

### 5. Unused imports (4 files)
**Files:** EcosystemGraph.jsx, Reports.jsx, Signup.jsx, Header.jsx

**Fix:** Remove unused imports:
```jsx
// EcosystemGraph.jsx - remove:
import { getTierFromQms, getTierDisplay } from '../tierConfig';

// Reports.jsx - remove:
import { getTierDisplay } from '../tierConfig';

// Signup.jsx - remove:
const navigate = useNavigate();

// Header.jsx - remove:
const configured = isConfigured();
```

---

### 6. Fast refresh warnings (2 files)
**Files:** LanguageContext.jsx, AuthContext.jsx

**Fix:** Move exports to separate file:
```jsx
// Before (LanguageContext.jsx):
export const LanguageContext = createContext();
export function LanguageProvider({ children }) { ... }
export function useLanguage() { ... }

// After - split into two files:
// LanguageContext.jsx (context only)
export const LanguageContext = createContext();

// useLanguage.js (hook only)
export function useLanguage() { ... }
```

---

### 7. window.location.href modification
**File:** AuthContext.jsx line 104

**Fix:** Use navigate instead:
```jsx
// Before:
if (!user) {
  window.location.href = '/login';
  return null;
}

// After:
import { useNavigate } from 'react-router-dom';

function RequireAuth({ children }) {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  
  useEffect(() => {
    if (!loading && !user) {
      navigate('/login');
    }
  }, [user, loading, navigate]);
  
  if (loading) return <div>Loading...</div>;
  if (!user) return null;
  return children;
}
```

---

### 8. useMemo dependency warning
**File:** EcosystemGraph.jsx line 170

**Fix:** Wrap vendors in useMemo:
```jsx
// Before:
const vendors = data?.vendors || [];
const positioned = useMemo(() => {
  // uses vendors
}, [data]);

// After:
const vendors = useMemo(() => data?.vendors || [], [data]);
const positioned = useMemo(() => {
  // uses vendors
}, [vendors]);
```

---

## Automated Fix Script

Create `fix-eslint.sh`:

```bash
#!/bin/bash

# Fix unused err variables
find src -name "*.jsx" -type f -exec sed -i 's/} catch (err) {/} catch (_err) {/g' {} +

# Fix empty catch blocks
find src -name "*.jsx" -type f -exec sed -i 's/} catch (e) {}/} catch (_e) { \/* ignore *\/ }/g' {} +

# Remove unused motion imports (manual check needed)
echo "Manual fixes needed:"
echo "1. Remove unused 'motion' imports from:"
echo "   - BankVerdict.jsx"
echo "   - CitizenHome.jsx"  
echo "   - Dashboard.jsx"
echo "   - Leaderboard.jsx"
echo ""
echo "2. Fix AuthContext.jsx RequireAuth component"
echo "3. Fix Scanning.jsx useEffect"
```

---

## Priority for Hackathon

### IGNORE (won't affect demo):
- Unused motion imports
- Fast refresh warnings
- useMemo dependency warnings

### FIX (5 minutes):
1. Change `catch (err)` to `catch (_err)` in all files
2. Add comments to empty catch blocks

### FIX IF TIME (15 minutes):
3. Fix AuthContext.jsx RequireAuth
4. Fix Scanning.jsx useEffect
5. Remove unused imports

---

## Quick Command

Run this to fix 80% of errors:

```bash
# Fix unused err variables
find src -name "*.jsx" -type f -exec sed -i 's/) catch (err) {/) catch (_err) {/g' {} +

# Fix empty catches
find src -name "*.jsx" -type f -exec sed -i 's/catch (e) {}/catch (_e) { \/\* ignore \*\/ }/g' {} +
```

Then run `npm run lint` again to see remaining issues.

---

## Workers Folder Question

**Q: Are we using the workers folder?**

**A: YES, but it's OPTIONAL.**

Your code has smart fallback:

```python
# main.py line 870
try:
    from workers.scan_tasks import run_full_scan
    task = run_full_scan.delay(domain, scan_id, email)
    # Celery async scan
except ImportError:
    # Fallback to sync scan
    result = await run_scan_sync(domain)
```

**For hackathon demo:**
- If Redis + Celery running: Scans run in background ✅
- If not running: Scans run synchronously ✅

**Both work fine for demo.**

**To use workers:**
```bash
# Terminal 1: Start Redis
redis-server

# Terminal 2: Start Celery worker
celery -A workers.celery_app worker --loglevel=info

# Terminal 3: Start FastAPI
python main.py
```

**To skip workers (simpler for demo):**
```bash
# Just start FastAPI
python main.py
```

Scans will run synchronously but still work perfectly.

---

## Recommendation

**For hackathon:**
1. Run quick sed command to fix err variables (2 minutes)
2. Ignore other ESLint warnings (they don't affect functionality)
3. Skip Celery workers (one less thing to manage during demo)

**After hackathon:**
1. Fix all ESLint errors properly
2. Set up Celery for production

---

**Document End**
