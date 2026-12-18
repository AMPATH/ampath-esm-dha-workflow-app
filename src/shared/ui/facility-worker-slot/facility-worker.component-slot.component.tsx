import React from 'react';
import PageHeader, { type PageHeaderProps } from '../page-header/page-header.component';

/**
 * Kept for the pages that already use it: renders the shared PageHeader
 * (facility status line, health worker, license alert, HIE health events).
 * New pages should import PageHeader directly and pass a title.
 */
const FacilityAndWorkerSlot: React.FC<PageHeaderProps> = (props) => <PageHeader {...props} />;

export default FacilityAndWorkerSlot;
