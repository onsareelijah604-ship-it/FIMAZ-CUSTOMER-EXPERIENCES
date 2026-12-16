require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const AfricasTalking = require('africastalking');
const supabase = require('./supabase');
const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());
app.use(cors());
app.use(express.json());

const africasTalking =
  process.env.AT_API_KEY && process.env.AT_USERNAME
    ? AfricasTalking({
        apiKey: process.env.AT_API_KEY,
        username: process.env.AT_USERNAME,
      })
    : null;

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'fimaz-server' });
});

app.post('/api/demo/send-sms', async (req, res) => {
  let customerPhone = '';
  let smsMessage = '';

  try {
    const { phone } = req.body;

    if (!phone) {
      return res.status(400).json({
        ok: false,
        message: 'Customer phone number is required.'
      });
    }

    customerPhone = String(phone).replace(/\s+/g, '');

    if (customerPhone.startsWith('07') ||
        customerPhone.startsWith('01')) {
      customerPhone = '+254' + customerPhone.slice(1);
    } else if (customerPhone.startsWith('254')) {
      customerPhone = '+' + customerPhone;
    }

    if (!/^\+254[17]\d{8}$/.test(customerPhone)) {
      return res.status(400).json({
        ok: false,
        message: 'Enter a valid Kenyan phone number.'
      });
    }

    smsMessage =
      'Thank you for choosing FIMAZ KINYOZI & COSMETICS! We truly appreciate your support. We look forward to serving you again.';

    if (!africasTalking) {
      return res.status(503).json({
        ok: false,
        message: 'Africa’s Talking is not configured.'
      });
    }

    const result = await africasTalking.SMS.send({
      to: [customerPhone],
      message: smsMessage
    });

    const recipients = result?.SMSMessageData?.Recipients || [];
    const recipient = recipients[0];

    const smsStatus =
      recipient?.statusCode === 101 || recipient?.status === 'Success'
        ? 'sent'
        : 'failed';

    const { error: dbError } = await supabase
      .from('sms_history')
      .insert([{
        phone: customerPhone,
        message: smsMessage,
        status: smsStatus,
        provider_response: result
      }]);

    if (dbError) {
      console.error('SMS history save error:', dbError.message);
      return res.status(500).json({
        ok: false,
        message: 'SMS processed, but history could not be saved.'
      });
    }

    return res.json({
      ok: true,
      message: 'SMS processed and history saved.',
      status: smsStatus
    });

  } catch (error) {
    console.error('SMS error:', error.message);

    if (customerPhone && smsMessage) {
      const { error: historyError } = await supabase
        .from('sms_history')
        .insert([{
          phone: customerPhone,
          message: smsMessage,
          status: 'failed',
          error_message: error.message
        }]);

      if (historyError) {
        console.error('History error:', historyError.message);
      }
    }

    return res.status(500).json({
      ok: false,
      message: 'Unable to process SMS.'
    });
  }
});
app.post('/api/demo/confirm-payment', async (req, res) => {
  try {
    const { customer_id, amount, transaction_reference } = req.body;

    if (!customer_id || !amount || !transaction_reference) {
      return res.status(400).json({
        ok: false,
        message: 'Missing payment details.'
      });
    }
// Prevent duplicate payment references
const { data: existingPayment, error: duplicateError } =
  await supabase
    .from('payments')
    .select('id')
    .eq('transaction_reference', transaction_reference)
    .maybeSingle();

if (duplicateError) throw duplicateError;

if (existingPayment) {
  return res.status(409).json({
    ok: false,
    message: 'This payment has already been processed.'
  });
}
    // Find customer
    const { data: customer, error: customerError } = await supabase
      .from('customers')
      .select('id, full_name, phone')
      .eq('id', customer_id)
      .single();

    if (customerError || !customer) {
      return res.status(404).json({
        ok: false,
        message: 'Customer not found.'
      });
    }

    // Save confirmed payment
    const { data: payment, error: paymentError } = await supabase
      .from('payments')
      .insert([{
        customer_id,
        amount,
        currency: 'KES',
        payment_method: 'M-Pesa',
        transaction_reference,
        status: 'confirmed'
      }])
      .select()
      .single();

    if (paymentError) throw paymentError;

    // Send thank-you SMS
    const smsMessage =
      'Thank you for your payment! FIMAZ KINYOZI appreciates your business. Karibu tena!';

    let phone = customer.phone.replace(/\s+/g, '');

    if (phone.startsWith('07') || phone.startsWith('01')) {
      phone = '+254' + phone.slice(1);
    } else if (phone.startsWith('254')) {
      phone = '+' + phone;
    }

    const result = await africasTalking.SMS.send({
      to: [phone],
      message: smsMessage
    });

    // Save SMS history
    const recipient = result?.SMSMessageData?.Recipients?.[0];

    const { error: smsError } = await supabase
      .from('sms_history')
      .insert([{
        phone,
        message: smsMessage,
        status: recipient?.statusCode === 101 ||
                recipient?.status === 'Success' ? 'sent' : 'failed',
        provider_response: result
      }]);

    if (smsError) throw smsError;

    res.json({
      ok: true,
      message: 'Payment saved and thank-you SMS processed.',
      payment_id: payment.id
    });

  } catch (error) {
    console.error('Payment confirmation error:', error.message);

    res.status(500).json({
      ok: false,
      message: 'Payment processing failed.'
    });
  }
});
app.get('/api/sms-history', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('sms_history')
      .select('id, phone, message, status, created_at')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw error;

    res.json({
      ok: true,
      records: data
    });
  } catch (error) {
    console.error('SMS history error:', error.message);

    res.status(500).json({
      ok: false,
      message: 'Unable to load SMS history.'
    });
  }
});
app.listen(PORT, '0.0.0.0', () => {
  console.log(`FIMAZ server running on port ${PORT}`);
});