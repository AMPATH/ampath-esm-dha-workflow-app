import { QueueEntryPriority, type TagType } from '../../types/types';

export function getTagType(val: number | string): TagType {
  if (val === 1 || val === '1') {
    return 'green';
  } else {
    return 'red';
  }
}

export const getTagClassByPriority = (priority: string): string => {
  let className: string;
  switch (priority) {
    case QueueEntryPriority.Emergency:
      className = 'emergencyTag';
      break;
    case QueueEntryPriority.VeryUrgent:
      className = 'emergencyTag';
      break;
    case QueueEntryPriority.Priority:
      className = 'priorityTag';
      break;
    case QueueEntryPriority.Urgent:
      className = 'priorityTag';
      break;
    case QueueEntryPriority.Routine:
      className = 'priorityTag';
      break;
    case QueueEntryPriority.NonUrgent:
      className = 'nonUrgentTag';
      break;
    case `${QueueEntryPriority.Emergency} PRIORITY`:
      className = 'emergencyTag';
      break;
    case `${QueueEntryPriority.NonUrgent} PRIORITY`:
      className = 'nonUrgentTag';
      break;
    case `${QueueEntryPriority.Priority} PRIORITY`:
      className = 'priorityTag';
      break;
    case 'NORMAL PRIORITY':
      className = 'priorityTag';
      break;
    case 'NOT URGENT':
      className = 'nonUrgentTag';
      break;
    default:
      className = 'gray';
  }
  return className;
};
