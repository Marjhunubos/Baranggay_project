import { createClient } from 'redis';

export default async function handler(req, res) {

  // ==========================================
  // CORS
  // ==========================================

  res.setHeader(
    'Access-Control-Allow-Origin',
    '*'
  );

  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, DELETE, OPTIONS'
  );

  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }


  // ==========================================
  // CHECK REDIS CONNECTION
  // ==========================================

  if (!process.env.REDIS_URL) {

    return res.status(500).json({
      error: 'REDIS_URL is not configured.'
    });

  }


  // ==========================================
  // CREATE REDIS CLIENT
  // ==========================================

  const redis = createClient({
    url: process.env.REDIS_URL
  });


  redis.on('error', (error) => {
    console.error('Redis Error:', error);
  });


  try {

    // Connect only once for this request
    await redis.connect();


    // ========================================
    // GET - LOAD ALL REPORTS
    // ========================================

    if (req.method === 'GET') {

      const data =
        await redis.get('barangay_reports');

      const reports =
        data ? JSON.parse(data) : [];

      return res.status(200).json(
        Array.isArray(reports)
          ? reports
          : []
      );
    }


    // ========================================
    // POST - SUBMIT REPORT
    // ========================================

    if (req.method === 'POST') {

      const {
        name,
        phone,
        concern
      } = req.body || {};


      // Check required fields

      if (!name || !phone || !concern) {

        return res.status(400).json({
          error: 'Name, phone, and concern are required.'
        });

      }


      // Get existing reports

      const data =
        await redis.get('barangay_reports');


      const reports =
        data ? JSON.parse(data) : [];


      // Find highest report ID

      let highestId = 0;


      for (const report of reports) {

        const match =
          String(report.id || '')
            .match(/\d+/);


        if (match) {

          const number =
            parseInt(match[0], 10);


          if (number > highestId) {
            highestId = number;
          }

        }

      }


      // Create new report

      const newReport = {

        id:
          '#' +
          String(highestId + 1)
            .padStart(3, '0'),

        name:
          String(name).trim(),

        phone:
          String(phone).trim(),

        concern:
          String(concern).trim(),

        status:
          'Pending',

        date:
          new Date().toLocaleDateString(
            'en-US',
            {
              month: 'short',
              day: 'numeric',
              year: 'numeric'
            }
          ),

        timestamp:
          Date.now()

      };


      // Put newest report first

      reports.unshift(newReport);


      // Save reports to Redis

      await redis.set(
        'barangay_reports',
        JSON.stringify(reports)
      );


      return res.status(200).json({

        message:
          'Report submitted successfully.',

        report:
          newReport

      });

    }


    // ========================================
    // PUT - UPDATE REPORT
    // ========================================

    if (req.method === 'PUT') {

      const {
        id,
        name,
        phone,
        concern,
        status
      } = req.body || {};


      if (!id) {

        return res.status(400).json({
          error: 'Report ID is required.'
        });

      }


      // Get reports

      const data =
        await redis.get('barangay_reports');


      let reports =
        data ? JSON.parse(data) : [];


      let found = false;


      // Update report

      reports =
        reports.map(report => {

          if (
            String(report.id) ===
            String(id)
          ) {

            found = true;


            return {

              ...report,

              name:
                name !== undefined
                  ? String(name).trim()
                  : report.name,

              phone:
                phone !== undefined
                  ? String(phone).trim()
                  : report.phone,

              concern:
                concern !== undefined
                  ? String(concern).trim()
                  : report.concern,

              status:
                status !== undefined
                  ? String(status)
                  : report.status

            };

          }


          return report;

        });


      if (!found) {

        return res.status(404).json({
          error: 'Report not found.'
        });

      }


      // Save updated reports

      await redis.set(
        'barangay_reports',
        JSON.stringify(reports)
      );


      return res.status(200).json({

        message:
          'Report updated successfully.'

      });

    }


    // ========================================
    // DELETE - DELETE REPORT
    // ========================================

    if (req.method === 'DELETE') {

      const {
        id
      } = req.body || {};


      if (!id) {

        return res.status(400).json({
          error: 'Report ID is required.'
        });

      }


      // Get reports

      const data =
        await redis.get('barangay_reports');


      let reports =
        data ? JSON.parse(data) : [];


      const oldLength =
        reports.length;


      // Remove report

      reports =
        reports.filter(report =>
          String(report.id) !==
          String(id)
        );


      if (
        reports.length ===
        oldLength
      ) {

        return res.status(404).json({
          error: 'Report not found.'
        });

      }


      // Save reports

      await redis.set(
        'barangay_reports',
        JSON.stringify(reports)
      );


      return res.status(200).json({

        message:
          'Report deleted successfully.'

      });

    }


    // ========================================
    // METHOD NOT ALLOWED
    // ========================================

    return res.status(405).json({

      error:
        `Method ${req.method} not allowed.`

    });


  } catch (error) {

    console.error(
      'API ERROR:',
      error
    );


    return res.status(500).json({

      error:
        req.method === 'GET'
          ? 'Failed to fetch reports'
          : req.method === 'POST'
            ? 'Failed to save report'
            : req.method === 'PUT'
              ? 'Failed to update report'
              : req.method === 'DELETE'
                ? 'Failed to delete report'
                : 'Server error',

      details:
        error.message

    });


  } finally {

    // ========================================
    // CLOSE REDIS CONNECTION
    // ========================================

    try {

      if (redis.isOpen) {
        await redis.quit();
      }

    } catch (closeError) {

      console.error(
        'Redis close error:',
        closeError
      );

    }

  }

}