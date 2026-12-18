import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import BillingClaimsDashboard, { resetBillingDateFilter } from './dashboard/v2/billing-claims-dashboard.component';
import { useBillingDashboardReset } from './billing-dashboard-reset';
import BillingClaimsReportsDashboard from './reports/billing-and-claims-reports-dashboard';

const BillingRoot: React.FC = () => {
  // Re-clicking "Accounting" in the side nav remounts the dashboard, which drops the
  // selected tab, drill-down and date filter back to their defaults.
  const [resetKey, setResetKey] = useState(0);
  useBillingDashboardReset(
    useCallback(() => {
      resetBillingDateFilter();
      setResetKey((k) => k + 1);
    }, []),
  );

  // This root only unmounts when the user navigates out of billing altogether — the
  // routes below swap under it without tearing it down — so its cleanup is the right
  // place to forget the date filter and have a return visit start on today.
  useEffect(() => () => resetBillingDateFilter(), []);

  return (
    <BrowserRouter basename={`${window.spaBase}/home/accounting`}>
      <Routes>
        <Route path="" element={<BillingClaimsDashboard key={resetKey} />} />
        <Route path="billing-claims-reports" element={<BillingClaimsReportsDashboard />} />
      </Routes>
    </BrowserRouter>
  );
};

export default BillingRoot;
