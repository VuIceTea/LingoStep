# Push notifications

1. Generate a VAPID key pair once with `npx web-push generate-vapid-keys` from apps/api. Keep the private key on the server.
2. Set `VAPID_SUBJECT` to a contact mailto: address or HTTPS URL, and set both VAPID keys. Set `PUSH_DELIVERY_ENABLED=true` to start the worker.
3. Web clients obtain the public key from GET /api/v1/notifications/push-config, subscribe using a service worker and register the subscription with the devices API.
4. Mobile clients register their Expo push token. Configure Expo project credentials for FCM/APNs in the mobile app. Set EXPO_ACCESS_TOKEN only when Expo push security requires it.

The worker queues new flashcard reminders for registered devices, retries transient failures and checks Expo receipts. A successful provider response does not prove that the user saw the notification. Expired destinations are disabled; registering again reactivates them. Old notifications are not sent on migration.

Web Push endpoints are limited to supported browser push services. Add new trusted provider hosts to push-config.ts before enabling another service.
