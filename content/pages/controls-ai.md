---
type: PageLayout
title: Controls & AI
metaTitle: Bob LeMieux — Controls & AI
metaDescription: 'Free browser tools for Primavera P6 schedules: a CPM scheduler, a 3D + 4D + EVM demo, XER to Excel parser, DCMA 14 and schedule quality checks, and an EVM progress tracker. Plus Marley1:
  local AI running on small edge hardware.'
socialImage: /images/marley1.jpg
colors: colors-a
sections:
- type: HeroSection
  title: Controls & AI
  colors: colors-f
  backgroundSize: full
  actions: []
  subtitle: Working project-controls tools you can use right now on your own P6 schedules and
    progress trackers, plus the local AI lab behind them. Everything runs in your browser,
    so your files never leave your computer.
  styles:
    self:
      height: auto
      width: wide
      padding:
      - pt-16
      - pb-8
      - pl-4
      - pr-4
      flexDirection: row
      textAlign: left
- type: FeaturedItemsSection
  colors: colors-f
  columns: 2
  title: Tools you can use
  subtitle: Each one opens with sample files, so you can see every report before using your own.
  items:
  - type: FeaturedItem
    title: Scheduler (P6-style CPM)
    subtitle: TypeScript · runs in your browser
    text: Open a Primavera P6 .xer, edit activities, logic and calendars, and reschedule it.
      Critical path, longest path and driving logic, float, baselines and variance,
      resource hours, earned value in hours, and update comparison. Saves back to .xer.
    actions:
    - type: Link
      label: Open the scheduler
      url: /tools/scheduler/
    styles:
      self:
        textAlign: left
  - type: FeaturedItem
    title: P6 Parser
    subtitle: Python · runs in your browser
    text: Turn a P6 .xer or .xml export into a typed, formatted Excel workbook, with every
      table plus an activity view, resource hours and costs, and calendars. Also runs 14
      schedule health checks.
    actions:
    - type: Link
      label: Open the parser
      url: /tools/p6-parser/
    styles:
      self:
        textAlign: left
  - type: FeaturedItem
    title: Schedule Quality (DCMA 14)
    subtitle: Python · runs in your browser
    text: DCMA 14-point assessment, a weighted quality score by WBS or activity code,
      update-to-update comparison, but-for delay analysis and a recovery finder that ranks
      ways to pull a late finish back.
    actions:
    - type: Link
      label: Check a schedule
      url: /tools/schedule-quality/
    styles:
      self:
        textAlign: left
  - type: FeaturedItem
    title: EVM Progress Tracker
    subtitle: Hours-weighted physical % complete
    text: Milestone-weighted progress (rules of credit) by drawing, rolled up to line item,
      discipline and project. Enter progress, close periods, and save your Excel tracker
      back with its formulas intact.
    actions:
    - type: Link
      label: Open the tracker
      url: /tools/evm/
    styles:
      self:
        textAlign: left
  - type: FeaturedItem
    title: Bob's Molecule (3D + 4D + EVM + quality)
    subtitle: three.js + Python · runs in your browser
    text: A 3D model, its P6 schedule, earned value and the DCMA 14 quality check bonded
      in one view. Scrub the timeline to watch the model build, and click any element,
      activity or failed check to trace it through the schedule and roll the EVM up for
      just that scope. Load your own .xer to run it on your job.
    actions:
    - type: Link
      label: Open the molecule
      url: /tools/molecule/
    styles:
      self:
        textAlign: left
  - type: FeaturedItem
    title: Bob's Free Molecule (free tools for everyone)
    subtitle: three.js · runs in your browser
    text: A 3D map of 113 free things anyone can use to learn and build, from AI and free GPUs
      to Blender, Godot, Arduino, open data, library cards and mentors. The free hive starter
      app colors what you know red, yellow or green, and a coach suggests your next step plus a
      road less traveled.
    actions:
    - type: Link
      label: Open the free molecule
      url: /tools/free-molecule/
    styles:
      self:
        textAlign: left
  styles:
    self:
      height: auto
      width: wide
      padding:
      - pt-8
      - pb-12
      - pl-4
      - pr-4
      textAlign: left
- type: DividerSection
  styles:
    self:
      width: wide
      padding:
      - pt-8
      - pb-8
      - pl-4
      - pr-4
      borderWidth: 1
      borderStyle: solid
- type: FeaturedProjectsSection
  colors: colors-f
  variant: variant-b
  showFeaturedImage: true
  showDescription: true
  showReadMoreLink: true
  showDate: false
  title: On the job
  projects:
  - content/pages/projects/turnover-readiness.md
  - content/pages/projects/controls-automation.md
  - content/pages/projects/schedule-cost-insight.md
  styles:
    self:
      height: auto
      width: wide
      padding:
      - pt-8
      - pb-12
      - pl-4
      - pr-4
      textAlign: left
- type: DividerSection
  styles:
    self:
      width: wide
      padding:
      - pt-8
      - pb-8
      - pl-4
      - pr-4
      borderWidth: 1
      borderStyle: solid
- type: FeaturedProjectsSection
  colors: colors-f
  variant: variant-b
  showFeaturedImage: true
  showDescription: true
  showReadMoreLink: true
  showDate: false
  title: Local AI
  projects:
  - content/pages/projects/marley1.md
  styles:
    self:
      height: auto
      width: wide
      padding:
      - pt-8
      - pb-12
      - pl-4
      - pr-4
      textAlign: left
- type: FeaturedItemsSection
  colors: colors-f
  columns: 3
  items:
  - type: FeaturedItem
    title: P6 Parser
    subtitle: Python · openpyxl
    text: Reads Primavera P6 XER and XML exports and writes a typed, analysis-ready Excel
      workbook. In development.
    styles:
      self:
        textAlign: left
  styles:
    self:
      height: auto
      width: wide
      padding:
      - pt-8
      - pb-12
      - pl-4
      - pr-4
      textAlign: left
---
