-- The cleanup is custom SQL: deleting a line left these rows behind, because foreign keys are not
-- enforced everywhere. Before the index, so that it is not updated for every deleted row.
DELETE FROM `track_points` WHERE `line_id` NOT IN (SELECT `id` FROM `lines`);
--> statement-breakpoint
DELETE FROM `tracks` WHERE `line_id` IS NULL OR `line_id` NOT IN (SELECT `id` FROM `lines`);
--> statement-breakpoint
DELETE FROM `line_points` WHERE `line_id` NOT IN (SELECT `id` FROM `lines`);
--> statement-breakpoint
DELETE FROM `tags_to_lines` WHERE `line_id` NOT IN (SELECT `id` FROM `lines`);
--> statement-breakpoint
CREATE INDEX `track_points_line_id_point_index_idx` ON `track_points` (`line_id`,`point_index`);
