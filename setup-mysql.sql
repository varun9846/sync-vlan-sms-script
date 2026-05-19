DROP TABLE IF EXISTS vlan;
DROP TABLE IF EXISTS sent_SMS;

CREATE TABLE sent_SMS (
    ID VARCHAR(50) PRIMARY KEY,
    phone_number VARCHAR(20),
    message TEXT,
    createdAt DATETIME(3),
    updatedAt DATETIME(3)
);

CREATE TABLE vlan (
    ID VARCHAR(50) PRIMARY KEY,
    vlan_id INT,
    message_id VARCHAR(50),
    createdAt DATETIME(3),
    updatedAt DATETIME(3),
    FOREIGN KEY (message_id) REFERENCES sent_SMS(ID)
);

-- Insert your exact data
INSERT INTO sent_SMS (ID, phone_number, message, createdAt, updatedAt) VALUES
('tz278yq0l03b5n5v1r0p8k2w', '0096898470577', 'Hi there', '2024-12-05 18:22:12.123', '2024-12-05 18:22:12.123'),
('cq6b4m9f10000w8q3x1b6m9k5', '0096898650587', 'Hello there', '2026-05-19 07:45:00.000', '2026-05-19 11:30:15.550'),
('m9b6w1r4k8v0x3n7p2l5q0tz', '0096897123456', 'Good morning', '2026-05-19 11:45:00.000', '2026-05-19 11:45:00.000'),
('f3r8k1p5w0z2x7n4m9l6v0qb', '0096895987654', 'See you later', '2026-05-18 09:15:30.450', '2026-05-19 10:20:12.890');

INSERT INTO vlan (ID, vlan_id, message_id, createdAt, updatedAt) VALUES
('ckz9u1a2b000401l5z4t9bku', 100, 'tz278yq0l03b5n5v1r0p8k2w', '2026-05-19 12:00:00.000', '2026-05-19 12:00:00.000'),
('ckz9u1a2b000501l5h2p7mjd', 100, 'cq6b4m9f10000w8q3x1b6m9k5', '2026-05-19 12:00:05.120', '2026-05-19 12:00:05.120'),
('ckz9u1a2b000601l5r8x1nsa', 200, 'm9b6w1r4k8v0x3n7p2l5q0tz', '2026-05-19 12:01:10.450', '2026-05-19 12:01:10.450'),
('ckz9u1a2b000701l5c5w3gfe', 300, 'f3r8k1p5w0z2x7n4m9l6v0qb', '2026-05-19 12:02:15.890', '2026-05-19 12:02:15.890');

SELECT '✅ Setup Completed Successfully!' as status;
SELECT COUNT(*) as sent_sms_rows FROM sent_SMS;
SELECT COUNT(*) as vlan_rows FROM vlan;