/* ==========================================================================
   FOLD® — frontend runtime configuration
   --------------------------------------------------------------------------
   API_BASE:
   - Leave empty ('') when the Express backend serves this frontend
     (local development and all-in-one deployments).
   - For a split deployment (frontend on Vercel, API on Render), set this to
     your Render backend origin, e.g. 'https://fold-studio-api.onrender.com'.
   ========================================================================== */
window.FOLD_API_BASE = window.FOLD_API_BASE || '';
