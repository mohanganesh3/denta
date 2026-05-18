# Inbound Telephony Bridge

Denta can rehearse inbound voice in-browser through the same Sarvam voice pipeline used by outbound
recall calls. Production inbound calls need a phone number, SIP bridge, and operator takeover policy
before unattended release.

## Production Path

1. Buy or port a Twilio phone number for the practice.
2. Bridge Twilio Media Streams or SIP into the server voice gateway.
3. Map each inbound call to a tenant, location, and operator queue.
4. Persist transcript rows and call state before any scheduling action.
5. Require HITL for scheduling, claim, ledger, or communication writes.

## Current Demo Boundary

The preview screen can start an in-browser call rehearsal, but it does not claim a live phone number
or unattended inbound answering. That wording is intentional and should not be softened.
