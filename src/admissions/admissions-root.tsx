import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AdmissionsHome from './admissions-home.component';


const AdmissionsRoot: React.FC = () => {
  return (
    <BrowserRouter basename={`${window.spaBase}/home/admissions`}>
      <Routes>
        <Route path="/" element={<AdmissionsHome/>} />
      </Routes>
    </BrowserRouter>
  );
};

export default AdmissionsRoot;
