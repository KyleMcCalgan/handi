// Where notifications come from. Neither of these is a secret.
//   VAPID_KEY     Firebase console → Project settings → Cloud Messaging → Web Push certificates (the public half)
//   NOTIFIER_URL  the address of the Worker in notifier/. Without it, it still looks for itself every minute.
export const VAPID_KEY = 'BD-ZSxfLPWDrJhRK5IB_nzZcMhVZ8VbXa6UhWgAETCCw85OAE67AVQdW-5MCtgwLenUSxsTjf8d8_zG4kAuIqzc';
export const NOTIFIER_URL = 'https://handi-notifier.handigolf.workers.dev/';
