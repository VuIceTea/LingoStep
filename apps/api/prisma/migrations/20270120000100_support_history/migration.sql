-- Only recover confirmed dates. Historical resolvers are unknown.
UPDATE "SupportTicket" t SET resolved_at = n.finished
FROM (SELECT user_id, data->>'key' AS ticket, max(created_at) AT TIME ZONE 'UTC' AS finished
 FROM notifications WHERE type='support' AND title='Yêu cầu đã được giải quyết. Hãy đánh giá hỗ trợ'
 GROUP BY user_id,data->>'key') n
WHERE t.status='resolved' AND t.resolved_at IS NULL AND t.student_id=n.user_id AND t.id::text=n.ticket;
