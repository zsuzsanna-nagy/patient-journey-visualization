import type { OcelAttribute, OcelEvent, OcelLog, OcelObject, OcelRelationship } from "./types";

export function attrMap(attributes?: OcelAttribute[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const attribute of attributes ?? []) {
    result[attribute.name] = attribute.value;
  }
  return result;
}

export function getAttr(
  source: OcelEvent | OcelObject | undefined,
  ...names: string[]
): string | number | null {
  if (!source) return null;
  const attributes = attrMap(source.attributes);
  for (const name of names) {
    const value = attributes[name];
    if (value !== undefined && value !== null && value !== "") {
      return value as string | number;
    }
  }
  return null;
}

export function formatDateTime(value: unknown): string {
  if (!value || typeof value !== "string") return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

export function formatDate(value: unknown): string {
  if (!value || typeof value !== "string") return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

export function dateKey(value: unknown): string {
  if (!value || typeof value !== "string") return "unknown";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toISOString().slice(0, 10);
}

export function buildObjectIndex(log: OcelLog): Map<string, OcelObject> {
  return new Map(log.objects.map((object) => [object.id, object]));
}

export function relatedObjects(
  event: OcelEvent,
  objectIndex: Map<string, OcelObject>,
  type: string
): OcelObject[] {
  return (event.relationships ?? [])
    .map((relationship) => objectIndex.get(relationship.objectId))
    .filter((object): object is OcelObject => Boolean(object && object.type === type));
}

export function firstRelatedObject(
  event: OcelEvent,
  objectIndex: Map<string, OcelObject>,
  type: string
): OcelObject | undefined {
  return relatedObjects(event, objectIndex, type)[0];
}

export function relationshipsByQualifier(
  relationships: OcelRelationship[] | undefined,
  qualifier: string
): OcelRelationship[] {
  return (relationships ?? []).filter(
    (rel) => rel.qualifier?.toLowerCase() === qualifier.toLowerCase()
  );
}

export function practitionerName(
  objectId: string | null | undefined,
  objectIndex: Map<string, OcelObject>
): string {
  if (!objectId) return "—";
  const object = objectIndex.get(objectId);
  return String(getAttr(object, "name", "Name") ?? objectId);
}

export function practitionerForRelationship(
  object: OcelObject,
  objectIndex: Map<string, OcelObject>,
  qualifier: string
): string {
  const relationship = relationshipsByQualifier(object.relationships, qualifier)[0];
  return practitionerName(relationship?.objectId, objectIndex);
}

export function objectsForRelationshipQualifier(
  object: OcelObject,
  objectIndex: Map<string, OcelObject>,
  qualifier: string,
  type?: string
): OcelObject[] {
  return relationshipsByQualifier(object.relationships, qualifier)
    .map((relationship) => objectIndex.get(relationship.objectId))
    .filter((related): related is OcelObject => Boolean(related && (!type || related.type === type)));
}

export function sortCareActivityEvents(events: OcelEvent[]): OcelEvent[] {
  return events
    .filter((event) => event.type === "Encounter")
    .slice()
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
}

export function truncate(text: string, maxLength = 140): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trim()}…`;
}

export function uniqueStrings(values: Array<string | null | undefined>): string[] {
  return Array.from(new Set(values.filter((value): value is string => Boolean(value))));
}

export function safeString(value: unknown, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}
