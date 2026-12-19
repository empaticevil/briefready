BriefReady — Enhanced Analysis Build
====================================

Run
---
Requires Node.js 18 or newer. No npm packages are required.

    node server.js

Then open http://localhost:3000

What changed in this build
--------------------------
- Preserves the existing black/silver visual system and the existing Three.js
  66,000-point female particle animation and its original external model URL.
- Expands request input to 50,000 characters for long client emails.
- Analyses sentence-level content across paragraphs and bullet-style lines.
- Captures exact source sentences as quotes rather than paraphrasing them.
- Separates explicit affirmative statements from negated, conditional, optional
  and otherwise qualified instructions.
- Detects a broader set of vague terms and explains why they need clarification.
- Checks 14 project-planning areas: pages/scope, features, deadlines, budget,
  content ownership, design references, acceptance criteria, revisions, hosting,
  languages, device/browser compatibility, third-party integrations, source-file
  and IP ownership, and accessibility.
- Prioritizes unresolved questions (P1/P2) and links each question to its
  missing decision.
- Review items can be reordered by drag-and-drop; confirmed item text remains
  synchronized with its checklist entry. Client questions can be edited inline.
- Improves small-screen layout while retaining the existing theme and animation.
- Keeps the existing server-backed account, draft and history synchronization.

Important account / OTP note
----------------------------
The supplied project originally supports username + password authentication,
with password change after sign-in. It does NOT contain an email/SMS delivery
provider, and no provider credentials were included in the uploaded ZIP.
Therefore this build does not claim to send real Gmail or phone OTPs or provide
OTP-based password recovery. Real OTP delivery requires a verified email/SMS
provider account and server-side credentials (for example, Resend for email or
Twilio for SMS), plus the corresponding verified-contact and recovery UI.
Do not enter provider secrets into index.html or commit them to GitHub.

Sync and deployment
-------------------
The server stores accounts, drafts and history in ./data. To use the same
account on different browsers/devices, deploy this server behind HTTPS and use
the same persistent DATA_DIR. Back up the data folder. The browser-only mode
continues to use local storage and does not sync across devices.

Environment options:
    PORT=8080 DATA_DIR=/path/to/persistent/data node server.js

The 3D model is loaded from its existing CloudFront URL, so the animation
requires an internet connection. The project also loads Three.js from jsDelivr.
