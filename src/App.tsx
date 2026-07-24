import { useEffect, useMemo, useState } from "react";
import type { OcelEvent, OcelLog, OcelObject } from "./types";
import {
  buildObjectIndex,
  firstRelatedObject,
  formatDateTime,
  formatDate,
  dateKey,
  getAttr,
  practitionerForRelationship,
  practitionerName,
  relatedObjects,
  relationshipsByQualifier,
  safeString,
  sortCareActivityEvents,
  truncate,
  uniqueStrings
} from "./ocelUtils";
import "./styles.css";

type EncounterBlockProps = {
  event: OcelEvent;
  encounterNumber: number;
};

type PatientFile = {
  label: string;
  url: string;
};

type DocumentModalState = {
  title: string;
  content: string;
} | null;

type DiagnosisModalState = {
  title: string;
  diagnoses: OcelObject[];
  objectIndex: Map<string, OcelObject>;
} | null;

type ProjectionTab = "department" | "primary" | "recorder" | "performer" | "diagnosis" | "procedure";

type SwimlaneItem = {
  perspectiveId: string;
  perspectiveLabel: string;
  dateKey: string;
  dateLabel: string;
  event: OcelEvent;
  label: string;
  title: string;
  careType: string;
};

const DEFAULT_PATIENT_FILES: PatientFile[] = [
  { label: "Patient 1", url: "/data/patient_001.json" }
];

const TAB_LABELS: Record<ProjectionTab, string> = {
  department: "Department",
  primary: "Practitioner: primary",
  recorder: "Practitioner: recorder",
  performer: "Practitioner: performer",
  diagnosis: "Diagnosis",
  procedure: "Procedure"
};

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <span className="field-value">{value === null || value === undefined || value === "" ? "—" : String(value)}</span>
    </div>
  );
}

function getPrimaryPractitioner(event: OcelEvent, objectIndex: Map<string, OcelObject>): OcelObject | undefined {
  const relationship = relationshipsByQualifier(event.relationships, "primary practitioner")[0];
  return relationship ? objectIndex.get(relationship.objectId) : undefined;
}

function getEventData(event: OcelEvent, objectIndex: Map<string, OcelObject>) {
  const department = firstRelatedObject(event, objectIndex, "Department");
  const primaryPractitioner = getPrimaryPractitioner(event, objectIndex);
  const diagnoses = relatedObjects(event, objectIndex, "Diagnosis");
  const procedures = relatedObjects(event, objectIndex, "Procedure");
  const documents = relatedObjects(event, objectIndex, "Document");

  return { department, primaryPractitioner, diagnoses, procedures, documents };
}

function getProcedureLabel(procedures: OcelObject[]): string {
  if (procedures.length === 0) return "No procedure";
  return getProcedureLabels(procedures).join("\n");
}

function getDiagnosisLabel(diagnosis: OcelObject, maxDescriptionLength = 52): string {
  const code = safeString(getAttr(diagnosis, "Code", "code"), "");
  const description = getAttr(diagnosis, "Description", "description");
  if (!code && !description) return "";
  if (description) return `${code} · ${truncate(String(description), maxDescriptionLength)}`;
  return code;
}

function getDiagnosisLabels(diagnoses: OcelObject[]): string {
  return diagnoses
    .map((diagnosis) => getDiagnosisLabel(diagnosis))
    .filter(Boolean)
    .join("\n");
}

function getFirstDiagnosisLabel(diagnoses: OcelObject[]): string {
  return diagnoses.length > 0 ? getDiagnosisLabels(diagnoses.slice(0, 1)) : "No diagnosis";
}

function getDocumentTypes(documents: OcelObject[]): string {
  return documents
    .map((document) => safeString(getAttr(document, "Type", "type"), ""))
    .filter(Boolean)
    .join(", ");
}

function eventDateKey(event: OcelEvent): string {
  return dateKey(getAttr(event, "AdmissionDateTime", "admissionDateTime") ?? event.time);
}

function eventDateLabel(event: OcelEvent): string {
  return formatDate(getAttr(event, "AdmissionDateTime", "admissionDateTime") ?? event.time);
}

function departmentNameForEvent(event: OcelEvent, objectIndex: Map<string, OcelObject>): string {
  const department = firstRelatedObject(event, objectIndex, "Department");
  return safeString(getAttr(department, "Name", "name"), "—");
}

function practitionerNamesForEvent(event: OcelEvent, objectIndex: Map<string, OcelObject>): string[] {
  const { primaryPractitioner, diagnoses, procedures } = getEventData(event, objectIndex);
  const names: string[] = [];

  if (primaryPractitioner) {
    const name = safeString(getAttr(primaryPractitioner, "Name", "name"));
    if (name && name !== "—") names.push(name);
  }

  for (const diagnosis of diagnoses) {
    const recorder = practitionerForRelationship(diagnosis, objectIndex, "recorder");
    if (recorder && recorder !== "—") names.push(recorder);
  }

  for (const procedure of procedures) {
    const performer = practitionerForRelationship(procedure, objectIndex, "performer");
    if (performer && performer !== "—") names.push(performer);
  }

  return uniqueStrings(names).sort((a, b) => a.localeCompare(b));
}

function eventHasPractitioner(event: OcelEvent, objectIndex: Map<string, OcelObject>, practitionerNameFilter: string): boolean {
  if (practitionerNameFilter === "__all__") return true;
  return practitionerNamesForEvent(event, objectIndex).includes(practitionerNameFilter);
}

function getProcedureLabels(procedures: OcelObject[]): string[] {
  return procedures.map((procedure) => {
    const code = safeString(getAttr(procedure, "Code", "code"));
    const description = getAttr(procedure, "Description", "description");
    return description ? `${code} · ${truncate(String(description), 52)}` : code;
  });
}

function getDiagnosisResourceLabel(diagnosis: OcelObject): string {
  const code = safeString(getAttr(diagnosis, "Code", "code"), diagnosis.id);
  const description = getAttr(diagnosis, "Description", "description");
  return description ? `${code} · ${truncate(String(description), 72)}` : code;
}

function getProcedureResourceLabel(procedure: OcelObject): string {
  const code = safeString(getAttr(procedure, "Code", "code"), procedure.id);
  const description = getAttr(procedure, "Description", "description");
  return description ? `${code} · ${truncate(String(description), 72)}` : code;
}

function labelWithDepartment(label: string, departmentName: string): string {
  return departmentName && departmentName !== "—" ? `${label}\nDepartment: ${departmentName}` : label;
}

function getPractitionersByRole(event: OcelEvent, objectIndex: Map<string, OcelObject>) {
  const { diagnoses, procedures } = getEventData(event, objectIndex);
  const primary = getPrimaryPractitioner(event, objectIndex);
  const recorders = diagnoses.map((diagnosis) => practitionerForRelationship(diagnosis, objectIndex, "recorder"));
  const performers = procedures.map((procedure) => practitionerForRelationship(procedure, objectIndex, "performer"));

  return {
    primary: primary ? safeString(getAttr(primary, "name", "Name")) : "—",
    recorders: uniqueStrings(recorders).join(", ") || "—",
    performers: uniqueStrings(performers).join(", ") || "—"
  };
}

function createHoverText(
  event: OcelEvent,
  objectIndex: Map<string, OcelObject>,
  tab: ProjectionTab,
  rowLabel: string
): string {
  const { department, diagnoses, procedures, documents } = getEventData(event, objectIndex);
  const practitioners = getPractitionersByRole(event, objectIndex);
  const admission = formatDateTime(getAttr(event, "AdmissionDateTime", "admissionDateTime") ?? event.time);
  const discharge = formatDateTime(getAttr(event, "DischargeDateTime", "dischargeDateTime"));
  const procedureLabel = getProcedureLabel(procedures);
  const diagnosisLabels = (tab === "recorder" ? getFirstDiagnosisLabel(diagnoses) : getDiagnosisLabels(diagnoses)) || "—";
  const documentTypes = getDocumentTypes(documents) || "—";
  const departmentName = safeString(getAttr(department, "Name", "name"));

  const common = [
    `Admission: ${admission}`,
    `Discharge: ${discharge}`,
    `Procedures: ${procedureLabel}`,
    `Diagnoses:\n${diagnosisLabels}`,
    `Documents: ${documentTypes}`
  ];

  if (tab === "department") {
    return [`Department: ${rowLabel}`, `Practitioner: ${practitioners.primary}`, ...common].join("\n");
  }

  if (tab === "primary") {
    return [`Practitioner: ${rowLabel}`, `Department: ${departmentName}`, ...common].join("\n");
  }

  if (tab === "recorder") {
    return [`Recorder: ${rowLabel}`, `Department: ${departmentName}`, ...common].join("\n");
  }

  if (tab === "performer") {
    return [`Procedure performer: ${rowLabel}`, `Department: ${departmentName}`, ...common].join("\n");
  }

  if (tab === "diagnosis") {
    return [`Diagnosis: ${rowLabel}`, `Department: ${departmentName}`, ...common].join("\n");
  }

  return [`Procedure: ${rowLabel}`, `Department: ${departmentName}`, ...common].join("\n");
}

function DiagnosisCard({ diagnosis, objectIndex }: { diagnosis: OcelObject; objectIndex: Map<string, OcelObject> }) {
  const code = getAttr(diagnosis, "Code", "code");
  const description = getAttr(diagnosis, "Description", "description");
  return (
    <article className="object-card diagnosis" key={diagnosis.id}>
      <div className="object-title">BNO {code ?? "—"}</div>
      <p className="description">{description ? String(description) : "No description available."}</p>
      <Field label="Type" value={getAttr(diagnosis, "Type", "type")} />
      <Field label="Laterality" value={getAttr(diagnosis, "laterality", "Laterality")} />
      <Field label="Recorder" value={practitionerForRelationship(diagnosis, objectIndex, "recorder")} />
    </article>
  );
}

function DiagnosisBlock({
  diagnoses,
  objectIndex,
  onShowAllDiagnoses
}: {
  diagnoses: OcelObject[];
  objectIndex: Map<string, OcelObject>;
  onShowAllDiagnoses: (diagnoses: OcelObject[]) => void;
}) {
  const visibleDiagnoses = diagnoses.length > 1 ? diagnoses.slice(0, 1) : diagnoses;

  return (
    <section className="inner-section">
      <h3>Diagnoses</h3>
      {diagnoses.length === 0 ? (
        <p className="empty">No diagnosis recorded.</p>
      ) : (
        <>
          <div className="object-list">
            {visibleDiagnoses.map((diagnosis) => (
              <DiagnosisCard diagnosis={diagnosis} objectIndex={objectIndex} key={diagnosis.id} />
            ))}
          </div>
          {diagnoses.length > 1 && (
            <button className="see-more-button" onClick={() => onShowAllDiagnoses(diagnoses)}>
              See more diagnoses ({diagnoses.length})
            </button>
          )}
        </>
      )}
    </section>
  );
}

function ProcedureBlock({ procedures, objectIndex }: { procedures: OcelObject[]; objectIndex: Map<string, OcelObject> }) {
  return (
    <section className="inner-section">
      <h3>Procedure</h3>
      {procedures.length === 0 ? (
        <p className="empty">No procedure recorded.</p>
      ) : (
        <div className="object-list">
          {procedures.map((procedure) => {
            const code = getAttr(procedure, "Code", "code");
            const description = getAttr(procedure, "Description", "description");
            return (
              <article className="object-card service" key={procedure.id}>
                <div className="object-title">OENO {code ?? "—"}</div>
                <p className="description">{description ? String(description) : "No description available."}</p>
                <Field label="Laterality" value={getAttr(procedure, "laterality", "Laterality")} />
                <Field label="Quantity" value={getAttr(procedure, "quantity", "Quantity")} />
                <Field label="Performer" value={practitionerForRelationship(procedure, objectIndex, "performer")} />
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function DocumentBlock({ documents, onOpen }: { documents: OcelObject[]; onOpen: (document: OcelObject) => void }) {
  return (
    <section className="inner-section">
      <h3>Documents</h3>
      {documents.length === 0 ? (
        <p className="empty">No document recorded.</p>
      ) : (
        <div className="document-list">
          {documents.map((document) => {
            const documentType = getAttr(document, "Type", "type") ?? "Document";
            const content = String(getAttr(document, "content", "Content") ?? "");
            return (
              <button
                className="document-chip"
                key={document.id}
                title={content ? truncate(content, 240) : "No content available"}
                onClick={() => onOpen(document)}
              >
                {String(documentType)}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function EncounterCard({
  event,
  objectIndex,
  onOpenDocument,
  onShowAllDiagnoses,
  compact = false,
  selected = false
}: {
  event: OcelEvent;
  objectIndex: Map<string, OcelObject>;
  onOpenDocument: (document: OcelObject) => void;
  onShowAllDiagnoses: (diagnoses: OcelObject[]) => void;
  compact?: boolean;
  selected?: boolean;
}) {
  const { department, primaryPractitioner, diagnoses, procedures, documents } = getEventData(event, objectIndex);

  return (
    <article className={compact ? "encounter-card compact-encounter-card" : "encounter-card"}>
        <header className="encounter-card-header">
        <div>
          <div className="eyebrow">{selected ? "Selected Encounter" : "Encounter"}</div>
        </div>
      </header>
      
      <div className={compact ? "compact-card-content" : "encounter-card-content"}>
        <section className="care-summary">
          <Field label="Admission" value={formatDateTime(getAttr(event, "AdmissionDateTime", "admissionDateTime") ?? event.time)} />
          <Field label="Discharge" value={formatDateTime(getAttr(event, "DischargeDateTime", "dischargeDateTime"))} />
          <Field label="Department" value={getAttr(department, "name", "Name")} />
          <Field label="Practitioner" value={getAttr(primaryPractitioner, "name", "Name")} />
        </section>

        <DiagnosisBlock diagnoses={diagnoses} objectIndex={objectIndex} onShowAllDiagnoses={onShowAllDiagnoses} />
        <ProcedureBlock procedures={procedures} objectIndex={objectIndex} />
        <DocumentBlock documents={documents} onOpen={onOpenDocument} />
      </div>
    </article>
  );
}

function DocumentModal({ state, onClose }: { state: DocumentModalState; onClose: () => void }) {
  if (!state) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2>{state.title}</h2>
          <button className="close-button" onClick={onClose}>Close</button>
        </div>
        <pre>{state.content || "No document content available."}</pre>
      </div>
    </div>
  );
}

function DiagnosisModal({ state, onClose }: { state: DiagnosisModalState; onClose: () => void }) {
  if (!state) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal diagnosis-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2>{state.title}</h2>
          <button className="close-button" onClick={onClose}>Close</button>
        </div>
        <div className="modal-object-list">
          {state.diagnoses.map((diagnosis) => (
            <DiagnosisCard diagnosis={diagnosis} objectIndex={state.objectIndex} key={diagnosis.id} />
          ))}
        </div>
      </div>
    </div>
  );
}

function makeSwimlaneItems(
  events: OcelEvent[],
  objectIndex: Map<string, OcelObject>,
  tab: ProjectionTab
): SwimlaneItem[] {
  const items: SwimlaneItem[] = [];

  for (const event of events) {
    const { department, primaryPractitioner, diagnoses, procedures } = getEventData(event, objectIndex);
    const careType = safeString(getAttr(event, "CareType", "careType"), "Unknown");
    const procedureLabel = getProcedureLabel(procedures);
    const diagnosisLabel = getDiagnosisLabels(diagnoses) || "No diagnosis";
    const departmentName = safeString(getAttr(department, "Name", "name"));

    if (tab === "department" && department) {
      const rowLabel = safeString(getAttr(department, "Name", "name"), department.id);
      items.push({
        perspectiveId: department.id,
        perspectiveLabel: rowLabel,
        dateKey: eventDateKey(event),
        dateLabel: eventDateLabel(event),
        event,
        label: procedureLabel,
        title: createHoverText(event, objectIndex, tab, rowLabel),
        careType
      });
    }

    if (tab === "primary" && primaryPractitioner) {
      const rowLabel = safeString(getAttr(primaryPractitioner, "Name", "name"), primaryPractitioner.id);
      items.push({
        perspectiveId: primaryPractitioner.id,
        perspectiveLabel: rowLabel,
        dateKey: eventDateKey(event),
        dateLabel: eventDateLabel(event),
        event,
        label: procedureLabel,
        title: createHoverText(event, objectIndex, tab, rowLabel),
        careType
      });
    }

    if (tab === "recorder") {
      const recorderIds = uniqueStrings(
        diagnoses.flatMap((diagnosis) => relationshipsByQualifier(diagnosis.relationships, "recorder").map((rel) => rel.objectId))
      );
      for (const recorderId of recorderIds) {
        const rowLabel = practitionerName(recorderId, objectIndex);
        items.push({
          perspectiveId: recorderId,
          perspectiveLabel: rowLabel,
          dateKey: eventDateKey(event),
          dateLabel: eventDateLabel(event),
          event,
          label: getFirstDiagnosisLabel(diagnoses),
          title: createHoverText(event, objectIndex, tab, rowLabel),
          careType
        });
      }
    }

    if (tab === "performer") {
      const performerIds = uniqueStrings(
        procedures.flatMap((procedure) => relationshipsByQualifier(procedure.relationships, "performer").map((rel) => rel.objectId))
      );
      for (const performerId of performerIds) {
        const rowLabel = practitionerName(performerId, objectIndex);
        items.push({
          perspectiveId: performerId,
          perspectiveLabel: rowLabel,
          dateKey: eventDateKey(event),
          dateLabel: eventDateLabel(event),
          event,
          label: procedureLabel,
          title: createHoverText(event, objectIndex, tab, rowLabel),
          careType
        });
      }
    }

    if (tab === "diagnosis") {
      for (const diagnosis of diagnoses) {
        const diagnosisCode = safeString(getAttr(diagnosis, "Code", "code"), diagnosis.id);
        const rowLabel = getDiagnosisResourceLabel(diagnosis);
        items.push({
          perspectiveId: diagnosisCode,
          perspectiveLabel: rowLabel,
          dateKey: eventDateKey(event),
          dateLabel: eventDateLabel(event),
          event,
          label: labelWithDepartment(procedureLabel, departmentName),
          title: createHoverText(event, objectIndex, tab, rowLabel),
          careType
        });
      }
    }

    if (tab === "procedure") {
      for (const procedure of procedures) {
        const procedureCode = safeString(getAttr(procedure, "Code", "code"), procedure.id);
        const rowLabel = getProcedureResourceLabel(procedure);
        items.push({
          perspectiveId: procedureCode,
          perspectiveLabel: rowLabel,
          dateKey: eventDateKey(event),
          dateLabel: eventDateLabel(event),
          event,
          label: labelWithDepartment(getFirstDiagnosisLabel(diagnoses), departmentName),
          title: createHoverText(event, objectIndex, tab, rowLabel),
          careType
        });
      }
    }
  }

  return items;
}

function careTypeClass(careType: string): string {
  return `care-type-${careType.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

function BlockLabel({ label }: { label: string }) {
  const lines = label.split("\n").filter(Boolean);
  return (
    <span className="block-label-list">
      {lines.map((line, index) => {
        if (line.startsWith("Department:")) {
          return <span className="block-label" key={index}>{line}</span>;
        }
        const [code, ...rest] = line.split(" · ");
        const detail = rest.join(" · ");
        return (
          <span className="block-label" key={index}>
            <strong className="block-code">{code}</strong>
            {detail ? <span className="block-detail"> · {detail}</span> : null}
          </span>
        );
      })}
    </span>
  );
}

function SwimlaneView({
  tab,
  events,
  objectIndex,
  selectedEventId,
  onSelectEvent
}: {
  tab: ProjectionTab;
  events: OcelEvent[];
  objectIndex: Map<string, OcelObject>;
  selectedEventId: string | null;
  onSelectEvent: (event: OcelEvent) => void;
}) {
  const items = useMemo(() => makeSwimlaneItems(events, objectIndex, tab), [events, objectIndex, tab]);
  const perspectiveRows = useMemo(() => {
    const rowMap = new Map<string, string>();
    for (const item of items) rowMap.set(item.perspectiveId, item.perspectiveLabel);
    return Array.from(rowMap, ([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [items]);
  const dateColumns = useMemo(() => {
    const columnMap = new Map<string, string>();
    for (const item of items) columnMap.set(item.dateKey, item.dateLabel);
    return Array.from(columnMap, ([id, label]) => ({ id, label }));
  }, [items]);

  const columnWidths = useMemo(() => {
    const widths = new Map<string, number>();
    for (const column of dateColumns) {
      let maxItemsInCell = 1;
      for (const row of perspectiveRows) {
        const count = items.filter((item) => item.perspectiveId === row.id && item.dateKey === column.id).length;
        maxItemsInCell = Math.max(maxItemsInCell, count);
      }
      widths.set(column.id, Math.max(112, maxItemsInCell * 98 + 16));
    }
    return widths;
  }, [dateColumns, perspectiveRows, items]);

  if (items.length === 0) {
    return <p className="empty projection-empty">No encounters available for this view.</p>;
  }

  const gridTemplateColumns = `260px ${dateColumns.map((column) => `${columnWidths.get(column.id) ?? 112}px`).join(" ")}`;

  return (
    <div className="swimlane-scroll">
      <div className="swimlane-grid" style={{ gridTemplateColumns }}>
        <div className="swimlane-corner"><strong>Object perspective</strong></div>
        {dateColumns.map((column) => (
          <div className="swimlane-time" key={column.id} title={column.label}>
            <strong>{column.label}</strong>
          </div>
        ))}

        {perspectiveRows.map((row) => (
          <div className="swimlane-row-fragment" key={row.id}>
            <div className="swimlane-resource" title={row.label}>{row.label}</div>
            {dateColumns.map((column) => {
              const cellItems = items.filter((item) => item.perspectiveId === row.id && item.dateKey === column.id).slice().reverse();
              return (
                <div className="swimlane-cell compact-cell" key={`${row.id}-${column.id}`}>
                  {cellItems.map((item, index) => (
                    <button
                      key={`${item.event.id}-${index}`}
                      className={`swimlane-block ${careTypeClass(item.careType)} ${selectedEventId === item.event.id ? "selected" : ""}`}
                      title={item.title}
                      onClick={() => onSelectEvent(item.event)}
                    >
                      <BlockLabel label={item.label} />
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function ProjectionSection({
  events,
  objectIndex,
  selectedEvent,
  onSelectEvent,
  onOpenDocument,
  onShowAllDiagnoses
}: {
  events: OcelEvent[];
  objectIndex: Map<string, OcelObject>;
  selectedEvent: OcelEvent | null;
  onSelectEvent: (event: OcelEvent) => void;
  onOpenDocument: (document: OcelObject) => void;
  onShowAllDiagnoses: (diagnoses: OcelObject[]) => void;
}) {
  const [activeTab, setActiveTab] = useState<ProjectionTab>("department");

  return (
    <section className="projection-section">
      <div className="section-heading">
        <p className="eyebrow">Object-centric timeline projections</p>
        <h2>Explore encounters from different perspectives</h2>
        <p className="subtitle">
          Select an object perspective to reorganize the same encounters by department, practitioner role, diagnosis, or procedure. Columns represent admission dates, and multiple encounters on the same date are grouped within the corresponding cell.
        </p>
      </div>

      <div className="projection-detail-top">
        {selectedEvent ? (
          <EncounterCard event={selectedEvent} objectIndex={objectIndex} onOpenDocument={onOpenDocument} onShowAllDiagnoses={onShowAllDiagnoses} compact selected />
        ) : (
          <p className="empty">Click an encounter block to show the full encounter card here.</p>
        )}
      </div>

      <div className="projection-tabs" role="tablist" aria-label="Visualization perspectives">
        {(Object.keys(TAB_LABELS) as ProjectionTab[]).map((tab) => (
          <button
            key={tab}
            className={tab === activeTab ? "tab-button active" : "tab-button"}
            onClick={() => setActiveTab(tab)}
          >
            {TAB_LABELS[tab]}
          </button>
        ))}
      </div>

      <div className="projection-main">
        <SwimlaneView
          tab={activeTab}
          events={events}
          objectIndex={objectIndex}
          selectedEventId={selectedEvent?.id ?? null}
          onSelectEvent={onSelectEvent}
        />
      </div>
    </section>
  );
}

export default function App() {
  const [patientFiles, setPatientFiles] = useState<PatientFile[]>(DEFAULT_PATIENT_FILES);
  const [selectedPatientUrl, setSelectedPatientUrl] = useState(DEFAULT_PATIENT_FILES[0].url);
  const [log, setLog] = useState<OcelLog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [documentModal, setDocumentModal] = useState<DocumentModalState>(null);
  const [diagnosisModal, setDiagnosisModal] = useState<DiagnosisModalState>(null);
  const [selectedEvent, setSelectedEvent] = useState<OcelEvent | null>(null);
  const [overviewDepartmentFilter, setOverviewDepartmentFilter] = useState("__all__");
  const [practitionerFilter, setPractitionerFilter] = useState("__all__");

  useEffect(() => {
    fetch("/data/patients.json")
      .then((response) => (response.ok ? response.json() : DEFAULT_PATIENT_FILES))
      .then((files: PatientFile[]) => {
        if (Array.isArray(files) && files.length > 0) {
          setPatientFiles(files);
          setSelectedPatientUrl(files[0].url);
        }
      })
      .catch(() => {
        setPatientFiles(DEFAULT_PATIENT_FILES);
        setSelectedPatientUrl(DEFAULT_PATIENT_FILES[0].url);
      });
  }, []);

  useEffect(() => {
    setLog(null);
    setError(null);
    setSelectedEvent(null);
    setOverviewDepartmentFilter("__all__");
    setPractitionerFilter("__all__");

    fetch(selectedPatientUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load ${selectedPatientUrl}`);
        return response.json();
      })
      .then(setLog)
      .catch((err: Error) => setError(err.message));
  }, [selectedPatientUrl]);

  const objectIndex = useMemo(() => (log ? buildObjectIndex(log) : new Map<string, OcelObject>()), [log]);
  const events = useMemo(() => (log ? sortCareActivityEvents(log.events) : []), [log]);
  const departmentFilterOptions = useMemo(() => {
    const names = events.map((event) => departmentNameForEvent(event, objectIndex)).filter((name) => name !== "—");
    return uniqueStrings(names).sort((a, b) => a.localeCompare(b));
  }, [events, objectIndex]);
  const practitionerFilterOptions = useMemo(() => {
    return uniqueStrings(events.flatMap((event) => practitionerNamesForEvent(event, objectIndex))).sort((a, b) => a.localeCompare(b));
  }, [events, objectIndex]);
  const overviewEvents = useMemo(() => {
    return events.filter((event) => {
      const matchesDepartment = overviewDepartmentFilter === "__all__" || departmentNameForEvent(event, objectIndex) === overviewDepartmentFilter;
      const matchesPractitioner = eventHasPractitioner(event, objectIndex, practitionerFilter);
      return matchesDepartment && matchesPractitioner;
    });
  }, [events, objectIndex, overviewDepartmentFilter, practitionerFilter]);
  const patient = useMemo(() => log?.objects.find((object) => object.type === "Patient"), [log]);
  const activeSelectedEvent = selectedEvent && overviewEvents.some((event) => event.id === selectedEvent.id)
    ? selectedEvent
    : overviewEvents[0] ?? null;

  function openDocument(document: OcelObject) {
    const title = String(getAttr(document, "Type", "type") ?? "Document");
    const content = String(getAttr(document, "content", "Content") ?? "");
    setDocumentModal({ title, content });
  }

  function openDiagnosisModal(diagnoses: OcelObject[]) {
    setDiagnosisModal({
      title: "Diagnoses",
      diagnoses,
      objectIndex
    });
  }

  const given = getAttr(patient, "givenName", "GivenName");
  const family = getAttr(patient, "familyName", "FamilyName");

  return (
    <main className="page">
      <header className="page-header">
        <div className="page-title-block">
          <p className="eyebrow">Object-centric patient journey visualization</p>
          <h1>Timeline of encounters</h1>
          <p className="subtitle page-introduction">
            Explore a patient journey as chronological encounter cards and object-centric timeline projections.
          </p>
        </div>

        <div className="page-controls">
          <aside className="patient-panel">
            <h2 className="control-panel-title">Select patient</h2>
            <p className="control-panel-description">Select the patient file.</p>
            <select
              id="patient-select"
              className="patient-select"
              value={selectedPatientUrl}
              onChange={(event) => setSelectedPatientUrl(event.target.value)}
            >
              {patientFiles.map((file) => (
                <option value={file.url} key={file.url}>{file.label}</option>
              ))}
            </select>
            {patient && (
              <section className="patient-facts" aria-label="Patient details">
                <div className="eyebrow">Patient details</div>
                <div className="care-summary patient-summary">
                  <Field
                    label="Name"
                    value={given || family ? `${given ?? ""} ${family ?? ""}`.trim() : "—"}
                  />
                  <Field label="Gender" value={getAttr(patient, "gender", "Gender")} />
                  <Field label="Birth date" value={formatDateTime(getAttr(patient, "birthDate", "BirthDate"))} />
                </div>
              </section>
            )}
          </aside>

          {log && (
            <aside className="filter-panel">
              <h2 className="control-panel-title">Filter encounters</h2>
              <p className="control-panel-description">Apply the same filters to the overview and all timeline projections.</p>
              <div className="overview-filter-group">
                <label className="filter-field">
                  <span className="field-label">Department</span>
                  <select
                    className="patient-select overview-filter"
                    value={overviewDepartmentFilter}
                    onChange={(event) => setOverviewDepartmentFilter(event.target.value)}
                  >
                    <option value="__all__">All departments</option>
                    {departmentFilterOptions.map((name) => (
                      <option value={name} key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label className="filter-field">
                  <span className="field-label">Practitioner</span>
                  <select
                    className="patient-select overview-filter"
                    value={practitionerFilter}
                    onChange={(event) => setPractitionerFilter(event.target.value)}
                  >
                    <option value="__all__">All practitioners</option>
                    {practitionerFilterOptions.map((name) => (
                      <option value={name} key={name}>{name}</option>
                    ))}
                  </select>
                </label>
              </div>
            </aside>
          )}
        </div>
      </header>

      {error && <p className="error">{error}</p>}
      {!log && !error && <p>Loading OCEL data...</p>}

      {log && (
        <>
          <section className="overview-section">
            <div className="section-heading compact-heading">
              <p className="eyebrow">Patient journey overview</p>
              <h2>Encounters in chronological order</h2>
              <p className="subtitle">
                Each card represents one encounter and groups its related diagnoses, procedures, and clinical documents.
              </p>
            </div>
            <div className="timeline" aria-label="Encounter timeline">
              {overviewEvents.map((event) => (
                <EncounterCard key={event.id} event={event} objectIndex={objectIndex} onOpenDocument={openDocument} onShowAllDiagnoses={openDiagnosisModal} />
              ))}
            </div>
            {overviewEvents.length === 0 && <p className="empty projection-empty">No encounters match the selected filters.</p>}
          </section>

          <ProjectionSection
            events={overviewEvents}
            objectIndex={objectIndex}
            selectedEvent={activeSelectedEvent}
            onSelectEvent={setSelectedEvent}
            onOpenDocument={openDocument}
            onShowAllDiagnoses={openDiagnosisModal}
          />
        </>
      )}

      <DocumentModal state={documentModal} onClose={() => setDocumentModal(null)} />
      <DiagnosisModal state={diagnosisModal} onClose={() => setDiagnosisModal(null)} />
    </main>
  );
}
