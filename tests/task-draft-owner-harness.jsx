// Local browser fixture only. This entry is never imported by the application.
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import TeamWorkspace from '../src/TeamWorkspace';
import '../src/styles.css';
import '../src/black-gold-theme.css';
function OwnerHarness(){
 const [url,setUrl]=useState('https://teamhub-test.supabase.co');
 useEffect(()=>{const change=event=>setUrl(event.detail);window.addEventListener('draft-test-backend',change);return()=>window.removeEventListener('draft-test-backend',change);},[]);
 return <TeamWorkspace initialArea="tasks" config={{url,publishableKey:'sb_publishable_test_only'}} onDemo={()=>{}}/>;
}
createRoot(document.getElementById('root')).render(<OwnerHarness/>);
