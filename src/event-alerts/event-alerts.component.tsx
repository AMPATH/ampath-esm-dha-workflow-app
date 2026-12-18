import React, { useEffect, useState } from 'react';
import styles from './event-alerts.component.scss';
import { type DetectedIssueBundleEntry } from './types/index';
import EventAlert from './event-alert/event-alert.component';
import { formatToTitleCase } from '../shared/utils/format-title-case';


function EventAlerts() {
  const [eventBubdleEntry]= useState<DetectedIssueBundleEntry[]>([]);

  useEffect(()=>{
    getDetectedIssues();
  },[]);

  async function getDetectedIssues(){
    /*
    const resp = await fetchDetectedIssues(payload);
    if(resp){
      setEventBundleEntry(resp);
    }
      */
  }
  function formatEventTitle(eventId: string){
     let eventTitle = '';
     if(!eventId){
         return eventTitle;
     }
     const eventIdArr = eventId.split('-');
     if(eventIdArr.length > 2){
           eventTitle = `${eventIdArr[1]} ${eventIdArr[0]} :`
     } 
     return formatToTitleCase(eventTitle);
  }

  if (!eventBubdleEntry?.length) {
    return null;
  }

  return (
    <div className={styles.alertList}>
      {
        eventBubdleEntry && eventBubdleEntry.length > 0 ? (<>
          
           {
            eventBubdleEntry.map((b)=>{
               return <EventAlert 
                    title={formatEventTitle(b.resource.id)}
                    message={b?.resource?.detail ?? ''}
                    kind='warning'
                    />
            })
           }
        
        </>): (<></>)
      }
      
    </div>
  );
}

export default EventAlerts;