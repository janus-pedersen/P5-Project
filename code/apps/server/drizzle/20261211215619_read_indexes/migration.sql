ALTER TABLE `tag` ADD `last_read_at` integer;--> statement-breakpoint
CREATE INDEX `packet_device_type_recieved_idx` ON `packet` (`device_cn`,`type`,`recieved`);--> statement-breakpoint
CREATE INDEX `packet_type_recieved_idx` ON `packet` (`type`,`recieved`);--> statement-breakpoint
UPDATE `tag` SET `last_read_at` = (SELECT max(`packet`.`timestamp`) FROM `packet_tag` INNER JOIN `packet` ON `packet`.`id` = `packet_tag`.`packet_id` WHERE `packet_tag`.`epc` = `tag`.`epc`);