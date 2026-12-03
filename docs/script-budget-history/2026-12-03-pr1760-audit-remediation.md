# Ward phone first load for the audit remediation

PR #1760 raises the limit for `/bedchart/ward/rph-adult-secure` from 665.1 to 665.4 KB gzipped. Hosted Linux measured 665.2 KB after the sending-ED scope correction, compared with 665.0 KB on main. The shared command and demo-data changes contribute a small first-load increase across the measured routes. The earlier ward build measured 665.4 KB. The ED route passed after the trim.

The new limit leaves 0.2 KB above the measured ward size under D-82. [Hosted measurement](https://github.com/BigSimmo/Ward-Flow/actions/runs/47067522325/job/144118749543)
