import React from 'react';
import { ConfigurableLink } from '@openmrs/esm-framework';

export const spaBasePath = `${window.spaBase}/workflow`;

const WorkflowRegistryLink = () => {
  return <ConfigurableLink to={`${spaBasePath}/registry`}>Registry</ConfigurableLink>;
};

export default WorkflowRegistryLink;
