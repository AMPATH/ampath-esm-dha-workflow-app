import { type Visit, type Location, type Concept, type Patient, type OpenmrsResource } from '@openmrs/esm-framework';

export interface QueueEntry {
  uuid: string;
  display: string;
  endedAt: string;
  locationWaitingFor: Location;
  patient: Patient;
  priority: Concept;
  priorityComment: string | null;
  providerWaitingFor: Provider;
  queue: Queue;
  startedAt: string;
  status: Concept;
  visit: Visit;
  sortWeight: number;
  queueComingFrom: Queue;
  previousQueueEntry: QueueEntry;
}

export interface Provider {
  uuid: string;
  display: string;
  comments: string;
  response?: string;
  person: OpenmrsResource;
  location: string;
  serviceType: string;
}

export interface Queue {
  uuid: string;
  display: string;
  name: string;
  description: string;
  location: Location;
  service: Concept;
  allowedPriorities: Array<Concept>;
  allowedStatuses: Array<Concept>;
}

export type TransitionQueueEntryDto = {
  queueEntryToTransition: string;
  newQueue?: string;
  newStatus?: string;
  newPriority?: string;
  newPriorityComment?: string;
};

export type TagColor = 'green' | 'gray' | 'blue' | 'red';

export enum QueueEntryStatus {
  Completed = 'COMPLETED',
  Waiting = 'WAITING',
  InService = 'IN SERVICE',
}

export enum QueueEntryPriority {
  Emergency = 'EMERGENCY',
  Priority = 'PRIORITY',
  NonUrgent = 'NON-URGENT',
  Routine = 'ROUTINE',
  Urgent = 'URGENT',
  VeryUrgent = 'VERY URGENT'
}

export type CreateQueueDto = {
  name: string;
  description: string;
  service: {
    uuid: string;
  };
  location: {
    uuid: string;
  };
};

export type QueueRoom = {
  uuid: string;
  display: string;
  name: string;
  description: string;
  queue: Queue;
};

export type CreateQueueRoomDto = {
  name: string;
  description: string;
  queue: {
    uuid: string;
  };
};

export type TagType =
  | 'red'
  | 'magenta'
  | 'purple'
  | 'blue'
  | 'cyan'
  | 'teal'
  | 'green'
  | 'gray'
  | 'cool-gray'
  | 'warm-gray'
  | 'high-contrast'
  | 'outline';
