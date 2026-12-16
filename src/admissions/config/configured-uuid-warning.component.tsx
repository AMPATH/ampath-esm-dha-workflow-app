import React from 'react';
import { InlineNotification } from '@carbon/react';
import { useConfiguredUuidCheck } from './use-configured-uuid-check';

const SHOWN = 5;

/** Warns admins when the ADT / ward-discharge config points at uuids the server does not have. */
const ConfiguredUuidWarning: React.FC = () => {
  const { missing } = useConfiguredUuidCheck();
  if (!missing.length) {
    return null;
  }

  const paths = missing.flatMap((m) => m.paths);
  const listed = paths.slice(0, SHOWN).join(', ');
  const more = paths.length > SHOWN ? ` and ${paths.length - SHOWN} more` : '';

  return (
    <InlineNotification
      kind="warning"
      lowContrast
      title="Admissions configuration needs attention."
      subtitle={`These settings point to records that don't exist on the server: ${listed}${more}. Actions that use them will fail until they are corrected. See the browser console for the full list.`}
    />
  );
};

export default ConfiguredUuidWarning;
