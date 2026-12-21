# Draft recovery

For [REQ-01](./requirements.md#REQ-01), keep the message available when a writer goes offline between composing and sending.

## State ownership

Both pages use `createDemoStore('feedback')`. Each preview pane owns its draft. The connection state travels separately as the `network` parameter.

| Event | Draft | User sees |
| --- | --- | --- |
| Type a message | Save on each input | The current text |
| Review offline | Keep the saved message | A preview and a reconnect button |
| Reconnect | Keep the same message | Send becomes available |
| Send | Clear the draft | A local confirmation |

## Verification

Open [AC-01](./requirements.md#AC-01) and run the recovery scenario. Edit the draft, return to review and reconnect. Confirm that Send uses the last edit. Start a new scenario and check that the text is gone.

**Boundary** Delivery is simulated. A production client would need a server acknowledgement before clearing the draft.
