import React from 'react';

export class AppErrorBoundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="sloty-recovery" role="alert">
        <div className="sloty-recovery-card">
          <p className="sloty-boot-brand">SLOTY</p>
          <h1>The cabinet needs a restart.</h1>
          <p>Reload to reopen the arcade. Your existing local save will not be cleared by this action.</p>
          <button type="button" onClick={() => window.location.reload()}>Reload arcade</button>
        </div>
      </main>
    );
  }
}
