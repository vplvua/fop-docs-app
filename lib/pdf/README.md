# `lib/pdf`

Act PDF rendering with `@react-pdf/renderer` (ADR
[D-040](../../docs/adr/D-040-pdf-direct-call.md)): `act-template.tsx` is the React
template, `render.ts` turns an act into a PDF buffer in the application process.
Fonts (DejaVu Sans) are embedded as base64 modules in `fonts/`, so rendering
needs neither network nor filesystem font lookup.

PDFs are rendered on demand from the act's snapshot fields and are not stored.

Refs: [`docs/prd.md`](../../docs/prd.md) FR-ACT-04..09.
