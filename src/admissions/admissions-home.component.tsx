import React, { useEffect, useState } from "react";
import styles from './admissions-home.component.scss';
import { ConfigurableLink, type Location, useSession } from "@openmrs/esm-framework";
import { getLocationByUuid } from "../shared/services/location.resource";
import { Card } from "@carbon/react/lib/components/Card";
import { Button, OverflowMenu, OverflowMenuItem, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@carbon/react";
import { Link } from "react-router-dom";
import { AdmissionsView } from "./types";
import AdmissionsDashboard from "./admissions-dashboard.component";
interface admissionsHomeProps {}
const AdmissionsHome: React.FC<admissionsHomeProps> = ()=>{
  const session = useSession();
  const sessionLocationUuid = session.sessionLocation?.uuid ?? '';
  const [wardLocations,setWardLocations] = useState<Location[]>();
  const [selectedWard,setSelectedWard] = useState<Location>();
  const [selectedView,setSelectedView] = useState<AdmissionsView>(AdmissionsView.WardList);
  useEffect(()=>{
    if(sessionLocationUuid){
         getLocationDetails(sessionLocationUuid);
    }
  },[sessionLocationUuid]);
  async function getLocationDetails(locationUuid: string){
      const location = await getLocationByUuid(locationUuid);
      if(location){
         if('childLocations' in location){
              if(location.childLocations.length > 0){
                  generateWardLocations(location.childLocations);
              }
         }
      }
  }
  function generateWardLocations(locations: Location[]){
     const wards = locations.filter((l)=>{
         return hasAdmissionLocationTag(l);
     });
     setWardLocations(wards);
  }
  function hasAdmissionLocationTag(location: any){
     const tags = location['tags'] ?? [];
     return location['tags'].some((t: any)=>{
        return t.display === 'Admission Location';
     });
  }
  function selectWard(ward:Location){
      setSelectedWard(ward);
      setSelectedView(AdmissionsView.Ward);
  }
  function toggleView(admissionsView: AdmissionsView){
     setSelectedView(admissionsView);
  }
  return <>
  
     <div className={styles.admissionsHomeLayout}>
        <div className={styles.admissionHomeHeader}>
            <h4>Wards</h4>
        </div>
        <div className={styles.admissionHomeContent}>
          {
            selectedView === AdmissionsView.WardList ?  (<>
             
             <div className={styles.wardListRow}>
                <Table size="lg">
                <TableHead>
                  <TableRow>
                    <TableHeader>No</TableHeader>
                    <TableHeader>Name</TableHeader>
                    <TableHeader>Action</TableHeader>
                  </TableRow>
                </TableHead>

                <TableBody>
                  {wardLocations && wardLocations.map((val, index) => (
                    <TableRow key={val.uuid ?? index}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell>{val.display}</TableCell>
                      <TableCell>
                       <Button kind="ghost" onClick={()=>selectWard(val)}>View</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            
            </>) : (<>            
            </>)
          }

          {
            selectedView === AdmissionsView.Ward && selectedWard ? (<>
        
             <AdmissionsDashboard ward={selectedWard}/>
              <div>
              <Button kind="tertiary" onClick={()=>toggleView(AdmissionsView.WardList)}>Back</Button>
               </div>
            </>): (<></>)
          }
          
        </div>
       
          
     </div>
  
  </>
}
export default AdmissionsHome;