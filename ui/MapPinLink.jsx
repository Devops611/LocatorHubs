import React, {useRef, useState} from 'react';
import {mapPinUrl} from './mapPinUrl.mjs';

export default function MapPinLink({pin}) {
  const url = mapPinUrl(pin);
  const input = useRef(null);
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Link copied.');
    } catch {
      input.current.focus();
      input.current.select();
      setMessage('Select Copy to copy the highlighted link.');
    }
  }
  async function share() {
    try {
      await navigator.share({title:'Shared map pin', url});
    } catch (error) {
      if (error.name !== 'AbortError') await copy();
    }
  }
  return <div>
    <label>Map link for this saved pin<input ref={input} value={url} readOnly onFocus={e=>e.target.select()}/></label>
    <a href={url} target="_blank" rel="noreferrer">View saved location</a>
    <button type="button" onClick={copy}>Copy link</button>
    {typeof navigator.share === 'function' && <button type="button" onClick={share}>Share link</button>}
    <p>Anyone with this link can view these coordinates on OpenStreetMap.</p>
    <span role="status">{message}</span>
  </div>;
}
