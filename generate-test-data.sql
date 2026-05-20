-- =============================================
-- VLAN SMS - Massive Test Data Generator
-- Generates realistic test data (you can run multiple times)
-- =============================================

-- Optional: Clear existing data (uncomment if needed)
-- TRUNCATE TABLE vlan;
-- TRUNCATE TABLE sent_SMS;

-- =============================================
-- 1. Generate sent_SMS Data
-- =============================================
DELIMITER //

DROP PROCEDURE IF EXISTS generate_sent_sms_data;
CREATE PROCEDURE generate_sent_sms_data(IN num_rows INT)
BEGIN
    DECLARE i INT DEFAULT 1;
    DECLARE batch_size INT DEFAULT 10000;  -- Insert in batches for speed
    DECLARE batch_count INT DEFAULT 0;

    START TRANSACTION;

    WHILE i <= num_rows DO
        INSERT INTO sent_SMS (ID, phone_number, message, createdAt, updatedAt)
        VALUES (
            UUID(),                                           -- Unique ID
            CONCAT('00968', LPAD(FLOOR(RAND()*89999999+10000000), 8, '0')),  -- Realistic Omani numbers
            CONCAT('Test message #', i, ' - ', 
                   ELT(FLOOR(RAND()*5)+1, 'Hello', 'Hi there', 'Good morning', 
                       'Meeting at 3pm', 'Thank you for your service')),
            NOW() - INTERVAL FLOOR(RAND()*90) DAY,           -- Last 90 days
            NOW()
        );

        SET i = i + 1;
        SET batch_count = batch_count + 1;

        -- Commit every batch to avoid long transaction
        IF batch_count >= batch_size THEN
            COMMIT;
            START TRANSACTION;
            SET batch_count = 0;
        END IF;
    END WHILE;

    COMMIT;
END //

DELIMITER ;

-- =============================================
-- 2. Generate vlan Data (linked to sent_SMS)
-- =============================================
DELIMITER //

DROP PROCEDURE IF EXISTS generate_vlan_data;
CREATE PROCEDURE generate_vlan_data(IN num_rows INT)
BEGIN
    DECLARE i INT DEFAULT 1;
    DECLARE batch_size INT DEFAULT 10000;

    START TRANSACTION;

    WHILE i <= num_rows DO
        INSERT INTO vlan (ID, vlan_id, message_id, createdAt, updatedAt)
        SELECT 
            UUID(),
            FLOOR(RAND()*400) + 100,                    -- VLAN IDs: 100 to 499
            ID,                                         -- Link to sent_SMS
            createdAt,
            NOW()
        FROM sent_SMS 
        ORDER BY RAND() 
        LIMIT 1;

        SET i = i + 1;

        IF i % batch_size = 0 THEN
            COMMIT;
            START TRANSACTION;
        END IF;
    END WHILE;

    COMMIT;
END //

DELIMITER ;

-- =============================================
-- 3. RUN THE GENERATOR
-- =============================================

-- Generate 500,000 records (change number as needed)
CALL generate_sent_sms_data(500000);

-- Generate matching vlan records
CALL generate_vlan_data(500000);

-- Show summary
SELECT 
    (SELECT COUNT(*) FROM sent_SMS) as sent_sms_count,
    (SELECT COUNT(*) FROM vlan) as vlan_count,
    (SELECT MIN(createdAt) FROM sent_SMS) as oldest_record,
    (SELECT MAX(createdAt) FROM sent_SMS) as newest_record;