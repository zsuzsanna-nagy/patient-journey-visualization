# Patient Journey Timeline Visualization

A React + TypeScript web application for visualizing object-centric healthcare event data represented in the OCEL 2.0 format.

The repository contains:
- the React/TypeScript visualization prototype,
- example OCEL 2.0 patient journey files,
- sample configuration for loading multiple patients.

## Related publication

This repository accompanies the paper **Patient Journey Visualization Using Object-Centric Event Logs**, submitted to the **OBJECTS 2026 Workshop**, co-located with the **23rd International Conference on Business Process Management (BPM 2026)**.

## What it shows

The prototype uses Encounter events as the temporal units of the patient journey. It includes:
- a newest-first chronological overview of encounter cards,
- a shared Department and Practitioner filter for the overview and timeline projections, including a no-filter option,
- timeline projection tabs for healthcare departments, practitioner roles, diagnoses, and procedures,
- projection rows based on the selected object perspective and date-based columns,
- grouping of multiple encounters occurring on the same date and object perspective into the same cell,
- selected encounter details with related Diagnosis, Procedure, and Document objects,
- a modal for document contents,
- a modal for showing all diagnoses when an encounter has multiple diagnoses, while projection blocks stay compact.

## Example data

The app loads patient files listed in:

```text
public/data/patients.json
```

The example files are in the `public/data/` folder. Example:

```text
public/data/patient_001.json
```

To add more patients, place additional OCEL files in `public/data/` and add them to `patients.json`.

## Prerequisites

Before running the application, install Node.js (version 18 or newer recommended), available from [nodejs.org](https://nodejs.org/). The Node.js installation includes npm.

## Installation

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Build a static version:

```bash
npm run build
```

Preview the static build:

```bash
npm run preview
```

## Project structure

- `src/App.tsx` — main visualization logic
- `src/ocelUtils.ts` — helper functions for OCEL attributes, dates, and relationships
- `src/types.ts` — TypeScript types
- `src/styles.css` — styling
- `public/data/patients.json` — patient file list
