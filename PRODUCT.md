# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The existing application supports school administrators and staff. The
boarding brief adds parents and students as future users of boarding and exeat
flows. The primary persona across the whole product remains undecided.

## Product Purpose

Darasa360 is a multi-tenant school-management application. Its current
workflows cover school administration, academics, students, fees and
co-curricular activities. The boarding foundation must let authorized school
staff manage boarding while preserving school and branch boundaries.

## Operating Context

Schools are tenants and may operate multiple branches. Staff access is
controlled by module permissions and tenant or branch scope. Academic years
and terms are part of the existing school calendar.

## Capabilities and Constraints

- The existing client uses React, TypeScript, Vite and Supabase/PostgreSQL.
- Boarding is optional; schools enable it explicitly.
- Boarding access is granted through the `boarding` module permission.
- The initial boarding scope supports full boarders and day students, not
  weekly boarding.
- Hostels are single-gender. Boarding fee changes take effect next term.
- Standard exeats require house-master approval. Parents and students may
  request them; student requests require guardian confirmation.
- Evening and lights-out are the initial roll-call sessions.
- Student property tracking is a per-term checklist.
- The product-wide primary persona and market positioning remain undecided.

## Product Principles

- Enforce tenant, branch and module permissions at the data boundary.
- Keep optional modules out of day-to-day navigation until enabled.
- Preserve auditable history for safety-sensitive boarding changes.
- Keep boarding workflows connected to existing student and academic records.
