# Teacher Portal Feature Parity & Workflow Upgrade Plan

This plan bridges the remaining workflow gaps between Darasa360's current Teacher Portal and the attached reference screens by introducing timetable-driven weekly lesson planning, a 6-step guided lesson builder, post-lesson delivery recording with unfinished-topic carry-forward, CBC scheme topic mapping with structured draft generation, an HOD supervision console, a Teacher Home quick-action launchpad with Teaching Notes, and a multi-class exam session wizard.

## User Review & Critical Decisions

> [!IMPORTANT]
> All core scope decisions from clarification are locked in below. Review the architectural suggestions and recommended defaults before clicking **Proceed** so code changes match your exact classroom and supervisory rules.

- **Confirmed Scope**: Implement all four workflows from the attached screens — (1) timetable-linked weekly lesson plans & delivery tracking, (2) CBC scheme topics with structured plan generation, (3) HOD supervision & review queue, and (4) multi-class exam session wizard.
- **Confirmed Draft Generation Strategy**: **Structured mapping** from Scheme of Work topics onto the teacher's recurring weekly timetable slots (zero external AI dependency; deterministic slot-by-slot allocation).
- **Confirmed Teacher Home Addition**: Add the **Start Here** 6-tile launchpad and a **Teaching Notes** sharing workspace directly alongside the existing Today overview.
- **Confirmed Supervision Placement**: Host the HOD **Supervision** view (teacher preparation metrics, review queue, and coverage behind plan) as a role-gated tab inside **Teacher Planning** rather than adding a separate route.
- **Recommended Guardrail (Preserved Separation)**: Keep **Grading** and **Assignments** on separate workspaces, keep **Timetable** and **Notices** separate, and preserve teacher role-scoped access rules while exposing exam-session creation inside **Grading** and HOD supervision inside **Planning**.

---

## 1. Overview & Gap Assessment Against Attached Screens

### What Exists Today vs. What Is Missing

| Area | Current State in Darasa360 | Missing / Gap vs. Attached Screens |
| :--- | :--- | :--- |
| **Teacher Home (Overview)** | Today KPIs, Next Lesson hero card, Due Tasks, 3+ Day Absence Alerts, Duties, Cover, Notices, and EN/SW switcher. | Missing the **Start Here** 6-card launchpad (`New test`, `Assign homework`, `Enter marks`, `Mark register`, `Send a message`, `Share notes`), quick links (`Find a learner`), and a teacher **Teaching Notes** repository. |
| **Weekly Lesson Plans** | Manual form to create standalone lesson plans and manual `Work Covered` log disconnected from timetable periods. | Missing week-by-week **Timetable-Driven Workspace** (`< Wk N >`, `Mon–Fri` day selector with status dots), KPI strip (`Scheduled`, `Prepared %`, `To Record`, `In Review`), and per-period `Prepare` / `Open` / `Record` actions. |
| **Lesson Plan Authoring** | Single basic form (`title`, `objectives`, `activities`). | Missing the **6-Step Lesson Journey** builder: sticky completion rail + readiness ring + print view, duration stepper (`30'–80'`), CBC curriculum alignment (`Strand`, `Sub-strand`, `Key Inquiry Question`), timed `Lesson Flow` timeline (`Introduction`, `Development`, `Application`, `Conclusion`), 2×2 `Assessment & Resources` quadrant, `Post-lesson reflection`, and `Review history`. |
| **Post-Lesson Delivery** | Simple topic/notes entry in `Work Covered`. | Missing the structured **Record lesson** modal (`Taught` / `Partly taught` / `Not taught`, actual content covered, `Learners present`, `Achieved the outcomes`, challenges, follow-up/reteaching, and **Carry unfinished content forward** toggle). |
| **Schemes of Work** | One row per week (`week_no`, `topic`, `objectives`, `activities`), manual HOD status toggle. | Missing **multi-topic per week** (`order_in_week`, `lessons_allocated`), CBC fields (`Strand`, `Sub-strand`, `Specific learning outcomes`, `Suggested activities`, `Resources`, `Assessment method`), `Active / Draft / Archived` lifecycle, auto-computed delivery coverage bars, `Print`, and **Generate lesson plans** mapping onto timetable slots. |
| **HOD Supervision** | Basic `Approve / Return` buttons when viewing an individual submitted scheme. | Missing a unified **Supervision** tab across all teachers: `Preparation & delivery by teacher` breakdown (`Scheduled`, `Plans`, `Prepared %`, `Recorded`, `Not Recorded`, `Review`, `Behind Plan`), `Review queue`, and `Coverage` behind-plan tracker. |
| **Exam / Assessment Setup** | Single-assessment modal for one class stream and one subject at a time. | Missing the **3-Step New Exam Session Wizard**: `Details` (Quick-start templates, total/pass marks, Kenyan KCSE / CBC rubric scale selector, exam date window & weekday pills) -> `Classes` (multi-grade / multi-stream selector) -> `Papers` (batch-generating linked assessments). |

---

## 2. User Experience, Suggestions & Visual Design

### Key User Flows

1. **Teacher Home (`Overview`) -> Quick Launch & Teaching Notes**
   - Above or right below the existing Next Lesson hero card, a **Start Here** 2×3 action grid gives instant single-click entry to `New Exam / Test`, `Assign Homework`, `Enter Marks`, `Mark Register`, `Send Parent Message`, and `Share Teaching Notes`, accompanied by clean inline links (`Timetable`, `Lesson Plans`, `Find a Learner`).
   - Clicking `Share Teaching Notes` opens a lightweight note composer/drawer where teachers post revision notes, reading guides, or study links scoped to a class stream and subject; published notes appear on the teacher's Teaching Notes card and in the Student Portal study view.

2. **Timetable-Driven Weekly Planning & Guided 6-Step Builder (`Planning -> This Week`)**
   - Teachers navigate weeks (`< Wk 1 · Date Range >` + `Today` reset) and view a 4-metric strip (`Scheduled`, `Prepared %`, `To Record`, `In Review`) computed directly from their weekly timetable slots.
   - Selecting any weekday (`Mon`–`Fri`) shows each scheduled period with its status (`Not planned`, `Draft`, `Awaiting review`, `Approved`, `Returned`). Unplanned slots offer `Prepare`; existing slots offer `Open` and `Record`.
   - Clicking `Prepare` or `Open` enters the **6-Step Lesson Plan Builder**:
     - Left sticky `Lesson Journey` rail showing step completion (`Details`, `Curriculum`, `Flow`, `Assess`, `Reflect`, `History`) and overall readiness percentage ring.
     - Emerald summary banner displaying date block, subject, stream, week/lesson sequence, time window, duration, and review status, plus `Print` and auto-save status.
     - **Step 1 (Details)**: Pre-filled from timetable; interactive `- / +` duration stepper with quick presets (`30'`, `35'`, `40'`, `60'`, `80'`).
     - **Step 2 (Curriculum Alignment)**: `Strand`, `Sub-strand`, `Lesson topic`, `Specific focus`, outcomes list, and a distinct `Key Inquiry Question` callout.
     - **Step 3 (Lesson Flow)**: Proportional stacked horizontal timeline bar validating total stage minutes against lesson duration (`40 / 40 min`), reorderable stages (`Introduction`, `Development`, `Application`, `Conclusion`, plus `+ Custom activity`).
     - **Step 4 (Assessment & Resources)**: 2×2 structural grid (`Teaching resources`, `Assessment`, `Differentiation`, `Homework / follow-up`).
     - **Step 5 (Post-Lesson Reflection)**: Triggered via `Record lesson` after the lesson bell.
     - **Step 6 (Review History)**: Immutable chronological feed of submissions, approvals, returns, and reviewer comments.

3. **Post-Lesson Delivery Modal (`Record lesson`) & Carry-Forward**
   - Selecting **Taught**, **Partly taught**, or **Not taught** adapts prompts (requiring a missed reason when `Not taught` is chosen).
   - `Learners present` auto-suggests the headcount from the day's saved classroom/lesson attendance register so teachers do not re-count manually, while allowing manual override for `Achieved the outcomes`.
   - Checking **Carry unfinished content forward** keeps the linked scheme topic in `IN_PROGRESS` state instead of `COVERED`, and automatically attaches a carry-forward banner + prefilled topic/follow-up notes to the teacher's next scheduled lesson slot for that class and subject.

4. **CBC Schemes of Work -> Multi-Topic Editor & Structured Plan Generation**
   - Schemes transition between `Draft`, `Active`, and `Archived`, display live progress (`X topics · Y planned lessons · Z covered`, completion bar), and offer `Print` and `Generate lesson plans`.
   - Weekly accordions (`W1`, `W2`, ...) hold ordered topics added via an **Add Topic** modal (`Week`, `Order in week`, `Lessons`, `Strand`, `Sub-strand`, `Topic`, `Specific learning outcomes`, `Suggested activities`, `Resources`, `Assessment method`, and `Delivery status` updated automatically from `Record lesson` entries).
   - Clicking **Generate lesson plans** runs a deterministic slot mapper: it pairs each topic's `lessons` allocation in order against the teacher's recurring weekly timetable periods for that subject and grade across term weeks, skipping slots that already have a plan and previewing the count before saving `DRAFT` lesson plans.

5. **HOD Supervision Tab (`Planning -> Supervision`, Role-Gated)**
   - Visible to users with `HOD`, `EXAMS_OFFICER`, `HEAD_TEACHER`, or school admin scope.
   - Displays 4 supervision KPIs (`Plans Prepared %`, `Awaiting Review`, `Lessons Not Recorded`, `Coverage Behind Plan`) and 3 sub-tabs:
     - **Teachers**: Preparation vs. delivery matrix per teacher (`Scheduled`, `Plans`, `Prepared %`, `Recorded`, `Not Recorded`, `Review`, `Behind Plan`) + selected teacher's latest plans.
     - **Review queue**: Submitted lesson plans awaiting HOD approval or return with mandatory feedback notes when returning.
     - **Coverage**: Class–subject pairs where recorded lessons trail scheduled scheme lessons, surfaced with a clear supportive note separating paperwork compliance from instructional delivery.

6. **3-Step Multi-Class Exam Session Wizard (`Grading -> New Exam Session`)**
   - Available from the Grading toolbar alongside single-assessment creation:
     - **Step 1 (Details)**: Session name, quick-start template chips (`CAT`, `Quiz`, `Assignment`, `Practical`, `Project`, `Mid-term`, `End of term`, `Mock exam`, `KCSE trial`), total/pass marks, grading scale (`Kenyan KCSE A–E` or school scales/rubrics), academic term, date range, daily start/end times, and exam-day weekday toggles (`Mon–Fri`, `Mon–Sat`, `All week`).
     - **Step 2 (Classes)**: Multi-grade and multi-stream card grid (`Select all | Clear`) showing selected stream count.
     - **Step 3 (Papers)**: Subject paper matrix per selected stream/grade (paper code/title, exam date/time slot, max mark override), batch-creating linked assessments that immediately open in the Gradebook mark sheet.

### High-Value Product & UX Suggestions

- **Smart Attendance Headcount Auto-Fill**: In `Record lesson`, automatically pre-populate `Learners present` from the saved daily/lesson register count for that class & date to eliminate double entry while preserving manual editability.
- **Carry-Forward Queue Badge on Next Slot**: When a lesson is recorded with `Carry unfinished content forward`, pin an actionable `Carried from [date]` note on the next timetable slot in `This week` so the reteaching prompt is never forgotten.
- **Anti-Slop Visual Restraint**: Maintain Darasa360's existing `Outfit` + `DM Serif Display` typography, `Forest / Mint / Ink` theme tokens, light/dark surface pairing, tabular figures (`tabular-nums`) across all timetable, KPI, and coverage tables, single-elevation flat borders, unboxed `·`-separated metadata instead of pill clutter, and `whitespace-nowrap shrink-0` buttons/tabs.
- **Teacher Access & Segregation Safeguard**: Enforce peer review in `Supervision -> Review queue` so an HOD who also teaches cannot approve their own submitted lesson plan, and keep `Grading` strictly decoupled from `Assignments` and `Timetable` decoupled from `Notices`.

---

## 3. Key Architectural Decisions & Trade-Offs

- **Decision 1: Extend Existing Planning & Assessment Schema Backwards-Compatibly**
  - *Chosen Approach*: Add structured tables/columns (`scheme_topics`, `lesson_plan_reviews`, `teaching_notes`, `exam_sessions`, plus lifecycle, timed flow, and reflection columns on `lesson_plans` and `work_covered`) alongside existing `scheme_weeks` rather than replacing existing data.
  - *Why*: Preserves all seeded data, current Gradebook mark-entry RPCs (`upsert_assessment_scores`), and existing tests without breaking links.
  - *Alternatives Considered*: Replacing `scheme_weeks` destructively, which would break existing migrations and require re-authoring active records.

- **Decision 2: Deterministic Slot-Allocation Mapper for `Generate lesson plans`**
  - *Chosen Approach*: Map ordered `scheme_topics` (using `lessons_allocated` per topic) round-robin/chronologically onto the teacher's active timetable slots for the matching subject and grade, populating `Curriculum alignment`, `Teaching resources`, `Assessment`, and a default 4-stage `Lesson Flow` timed to the slot's duration.
  - *Why*: Instantaneous, predictable, works identically offline/in-sandbox without external LLM latency or cost, and lets teachers refine every generated draft before submitting to HOD review.
  - *Alternatives Considered*: Runtime LLM generation, which introduces variable latency and was deprioritized per your preference.

- **Decision 3: Multi-Class Exam Sessions Generate Standard `assessments` Rows**
  - *Chosen Approach*: Store the session header and timetable schedule in `exam_sessions`, and materialize each class-subject paper as a standard `assessments` row linked via `exam_session_id`.
  - *Why*: Every generated paper automatically inherits optimistic concurrency locking, CBC rubrics, Excel/CSV import/export, Score History, and SoD mark-change requests without duplicating grading logic.
  - *Alternatives Considered*: Separate parallel grading tables for exams, which would fragment reporting and transcript consolidation.

---

## 4. Technical Architecture & Data Strategy

### System Component & State Flow

```
┌────────────────────────────────────────────────────────────────────────────┐
│                       Darasa360 Teacher Workspace                          │
├──────────────────┬─────────────────────────┬───────────────────────────────┤
│  Overview Home   │  Planning & Supervision │  Grading & Exam Sessions      │
│  - Start Here    │  - This Week (Timetable)│  - New Exam Session Wizard    │
│  - Teaching Notes│  - 6-Step Lesson Builder│    (Details -> Classes ->     │
│  - Find Learner  │  - Record Lesson Modal  │     Papers -> Assessments)    │
│                  │  - CBC Schemes & Topics │  - Existing Mark Sheet / CBC  │
│                  │  - HOD Supervision Tab  │                               │
└────────┬─────────┴────────────┬────────────┴──────────────┬────────────────┘
         │                      │                           │
         ▼                      ▼                           ▼
┌────────────────────────────────────────────────────────────────────────────┐
│              Unified Teacher Portal API & Validation Layer                 │
│  - Weekly Slot Aggregation (timetable + plans + work_covered + carry-fwd)  │
│  - Deterministic Scheme-to-Timetable Lesson Plan Generator                 │
│  - Delivery Rollup Engine (updates scheme_topics delivery_status)          │
│  - HOD Supervision Aggregator & Peer-Only Review Transition                │
│  - Exam Session Batch Creator -> Standard Assessments + Existing Score RPC │
└────────┬──────────────────────────────────────────────────┬────────────────┘
         │                                                  │
         ▼                                                  ▼
┌─────────────────────────────────┐      ┌───────────────────────────────────┐
│  Supabase Postgres + RLS Policies│      │  Synchronized Mock DB & Seed Data │
│  - scheme_topics                │      │  - Full local parity for offline  │
│  - lesson_plans (6-step JSONB)  │      │    demo, Vitest & UI testing      │
│  - work_covered (reflection/fwd)│      └───────────────────────────────────┘
│  - lesson_plan_reviews          │
│  - teaching_notes               │
│  - exam_sessions                │
└─────────────────────────────────┘
```

### Data Model Extensions

- **Schemes & Topics (`schemes_of_work`, `scheme_topics`)**:
  - Extend `schemes_of_work` status enum with `ARCHIVED` alongside `DRAFT`, `SUBMITTED`, `APPROVED`, `RETURNED` (and treat `APPROVED`/`ACTIVE` consistently in UI).
  - Add `scheme_topics` supporting multiple ordered topics per week: `week_no`, `order_in_week`, `lessons_allocated`, `strand`, `sub_strand`, `topic`, `specific_learning_outcomes`, `suggested_activities`, `resources`, `assessment_method`, `delivery_status` (`PLANNED` | `IN_PROGRESS` | `COVERED` | `MOVED` | `SKIPPED`), and `status_reason`.
- **Guided Lesson Plans & Audit (`lesson_plans`, `lesson_plan_reviews`)**:
  - Extend `lesson_plans` with `scheme_topic_id`, `duration_minutes`, `status` (`DRAFT` | `SUBMITTED` | `APPROVED` | `RETURNED`), `submitted_at`, `reviewed_by`, `reviewed_at`, `review_note`, and structured `content` JSON (`strand`, `sub_strand`, `topic`, `specific_focus`, `outcomes`, `key_inquiry_question`, `flow_stages[]`, `resources`, `assessment`, `differentiation`, `homework`).
  - Add append-only `lesson_plan_reviews` (`actor_id`, `action`, `comment`, `created_at`) powering Step 6 (`Review history`).
- **Post-Lesson Delivery (`work_covered`)**:
  - Extend `work_covered` with `lesson_plan_id`, `scheme_topic_id`, `outcome_status` (`TAUGHT` | `PARTLY_TAUGHT` | `NOT_TAUGHT`), `learners_present`, `learners_achieved`, `challenges`, `follow_up`, `carry_forward` (`boolean`), and `carried_from_id`.
- **Teaching Notes & Exam Sessions (`teaching_notes`, `exam_sessions`, `assessments.exam_session_id`)**:
  - Add `teaching_notes` (`teacher_id`, `classroom_id`, `subject_id`, `title`, `body`, `resource_url`, `published`, `created_at`).
  - Add `exam_sessions` (`title`, `template_key`, `total_marks`, `pass_mark`, `grading_scale_id`, `academic_term_id`, `start_date`, `end_date`, `daily_start_time`, `daily_end_time`, `exam_days[]`, `classroom_ids[]`) and nullable `exam_session_id` on `assessments`.

### Interactive Component & State Mapping

- **Weekly Slot Engine**: Computes all lessons for any Mon–Fri week from `timetable_entries` (including assigned cover lessons), joins `lesson_plans` and `work_covered` by `(timetable_entry_id, date)`, calculates `Prepared %`, `To Record` (past periods without delivery records), and `In Review`, and surfaces carried-forward prompts from the prior `PARTLY_TAUGHT` / `NOT_TAUGHT` entry.
- **6-Step Builder State**: Tracks live dirty fields, recalculates `Lesson Flow` minute totals (`sum(stage.minutes)` vs `duration_minutes`), computes step completion (`4 planning steps done -> % Ready`), persists cleanly via `saveLessonPlan`, transitions status via `submitLessonPlan` / `reviewLessonPlan` (writing `lesson_plan_reviews`), and renders a clean print view via `window.print()`.
- **Record Lesson Handler**: Saves delivery row in `work_covered`, rolls up total `TAUGHT` / `PARTLY_TAUGHT` logs against `scheme_topics.lessons_allocated` to automatically update `delivery_status` (`IN_PROGRESS` while `carry_forward` is true or delivered < allocated; `COVERED` once complete without carry-forward), and flags alerts if attendance count exceeds stream enrollment.
- **HOD Supervision State**: Aggregates across all tenant teachers (respecting branch scope), enforces non-self-approval (`actorId !== plan.teacher_id`), and filters `Review queue` and `Coverage` (`Behind Plan` when scheduled timetable sessions elapsed exceed recorded lessons + covered topics).
- **Exam Session Wizard**: Validates date order, pass mark <= total marks, and at least one selected stream & paper, then creates the `exam_sessions` header plus all per-stream `assessments` rows in a single batch action.

### Security & Access Safeguards

- **Tenant & Role-Scoped Database Rules**: All new tables (`scheme_topics`, `lesson_plan_reviews`, `teaching_notes`, `exam_sessions`) enforce strict tenant isolation via PostgreSQL RLS policies, allowing teachers to mutate only their own plans, delivery logs, and teaching notes while scoping HOD approvals to `HOD` / `EXAMS_OFFICER` / `ADMIN` roles.
- **Separation of Duties & Safe Inputs**: HOD plan reviews block self-approval (`teacher_id <> auth.uid()`), append-only `lesson_plan_reviews` preserve immutable moderation history, and resource URLs in `teaching_notes` validate against safe `http:` / `https:` schemes with standard React text bindings (no raw HTML injection).
- **Parameterized Queries & Atomic Rollups**: All queries and status rollups use parameterized Supabase client filters and validated state enums, keeping mock database parity synchronized with the SQL migration.
