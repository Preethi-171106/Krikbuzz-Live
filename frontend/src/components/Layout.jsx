import React from 'react';
import { Navbar } from './Navbar';

export function Layout({ isLive, onNavigate, children }) {
  return (
    <div className="app-shell">
      <Navbar isLive={isLive} onNavigate={onNavigate} />
      <main className="main-content">{children}</main>
    </div>
  );
}
