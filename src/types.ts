export type OcelAttribute = {
  name: string;
  value: unknown;
};

export type OcelRelationship = {
  objectId: string;
  qualifier?: string;
};

export type OcelObject = {
  id: string;
  type: string;
  attributes?: OcelAttribute[];
  relationships?: OcelRelationship[];
};

export type OcelEvent = {
  id: string;
  type: string;
  time: string;
  attributes?: OcelAttribute[];
  relationships?: OcelRelationship[];
};

export type OcelLog = {
  eventTypes?: unknown[];
  objectTypes?: unknown[];
  events: OcelEvent[];
  objects: OcelObject[];
};
