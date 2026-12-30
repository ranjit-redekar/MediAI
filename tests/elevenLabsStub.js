// Only the standalone demo server aliases the SDK to this fixture.
export const Conversation = {
  async startSession({ conversationToken, clientTools, onMessage, onModeChange }) {
    if (conversationToken !== 'fixture') throw Error('Missing test token');
    const control = document.createElement('button');
    control.textContent = 'Simulate option two';
    control.className = 'ops-pill';
    const dialog = document.querySelector('[role=dialog]');
    dialog.append(control);
    control.onclick = () => {
      onMessage({ role: 'user' });
      clientTools.review_time({ option: 2 });
    };
    onMessage({ role: 'user' });
    clientTools.find_times({ query: 'Cardiology' });
    onModeChange({ mode: 'listening' });
    return {
      setMicMuted(value) {
        control.disabled = value;
      },
      async endSession() {
        control.remove();
      },
    };
  },
};
