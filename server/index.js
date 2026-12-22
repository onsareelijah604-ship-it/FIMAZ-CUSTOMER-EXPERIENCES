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
app.get('/api/debug/daraja', (req, res) => {
  res.json({
    shortcodePresent: Boolean(process.env.DARAJA_STK_SHORTCODE),
    passkeyPresent: Boolean(process.env.DARAJA_PASSKEY),
    shortcodeLength: (process.env.DARAJA_STK_SHORTCODE || '').length,
    passkeyLength: (process.env.DARAJA_PASSKEY || '').length
  });
});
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
// ========================================
// FIMAZ M-PESA STK PUSH
// ========================================

function getStkTimestamp() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${values.year}${values.month}${values.day}${values.hour}${values.minute}${values.second}`;
}

function normalizeStkPhone(phone) {
  let number = String(phone).replace(/\D/g, '');

  if (number.startsWith('0')) {
    number = '254' + number.slice(1);
  }

  if (!/^254[17]\d{8}$/.test(number)) {
    throw new Error('Enter a valid Kenyan M-Pesa number.');
  }

  return number;
}

const darajaBaseUrl =
  process.env.DARAJA_ENV === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';

async function getDarajaToken() {
  const key = process.env.DARAJA_CONSUMER_KEY;
  const secret = process.env.DARAJA_CONSUMER_SECRET;

  if (!key || !secret) {
    throw new Error('Daraja credentials are missing.');
  }

  const credentials = Buffer
    .from(`${key}:${secret}`)
    .toString('base64');

  const response = await fetch(
    `${darajaBaseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      headers: {
        Authorization: `Basic ${credentials}`
      }
    }
  );
console.log('FIMAZ QUERY FINAL URL:', response.url);
console.log('FIMAZ QUERY REDIRECTED:', response.redirected);
 const data = await response.json();

console.log('FIMAZ STK QUERY HTTP STATUS:', response.status);
console.log('FIMAZ STK QUERY RESPONSE:', data);



  if (!response.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
      data.error ||
      'Unable to authenticate with Safaricom.'
    );
  }

  return data.access_token;
}
app.get('/api/debug/daraja-auth', async (req, res) => {
  try {
    await getDarajaToken();

    res.json({
      ok: true,
      message: 'Safaricom Sandbox authentication successful.'
    });
  } catch (error) {
    console.error('Daraja authentication test:', error.message);

    res.status(400).json({
      ok: false,
      message: error.message
    });
  }
});
// 1. SEND STK PUSH
app.post('/api/payments/stk-push', async (req, res) => {
  try {
    const { phone, amount } = req.body;

    const customerPhone = normalizeStkPhone(phone);
    const paymentAmount = Number(amount);

    if (!Number.isSafeInteger(paymentAmount) || paymentAmount < 1) {
      return res.status(400).json({
        ok: false,
        message: 'Enter a valid whole-number payment amount.'
      });
    }

    const shortcode = process.env.DARAJA_STK_SHORTCODE;
    const passkey = process.env.DARAJA_PASSKEY;

    if (!shortcode || !passkey) {
      throw new Error('STK shortcode or passkey is missing.');
    }

    const token = await getDarajaToken();
    const timestamp = getStkTimestamp();

    const password = Buffer
      .from(`${shortcode}${passkey}${timestamp}`)
      .toString('base64');

    const stkResponse = await fetch(
      `${darajaBaseUrl}/mpesa/stkpush/v1/processrequest`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          BusinessShortCode: shortcode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: 'CustomerPayBillOnline',
          Amount: paymentAmount,
          PartyA: customerPhone,
          PartyB: shortcode,
          PhoneNumber: customerPhone,
          CallBackURL:
            'https://fimaz-backend.onrender.com/api/payments/stk-callback',
          AccountReference: 'FIMAZ',
          TransactionDesc: 'FIMAZ service payment'
        })
      }
    );

    const result = await stkResponse.json();
console.log('Safaricom STK response:', stkResponse.status, result);
    if (!stkResponse.ok || result.ResponseCode !== '0') {
      return res.status(400).json({
        ok: false,
        message: result.errorMessage ||
          result.ResponseDescription ||
          'Safaricom could not initiate the payment.'
      });
    }

    const { error: saveError } = await supabase
      .from('stk_push_requests')
      .insert([{
        checkout_request_id: result.CheckoutRequestID,
        phone: customerPhone,
        amount: paymentAmount,
        status: 'pending'
      }]);

    if (saveError) {
      console.error('STK request save error:', saveError.message);
      throw new Error('Unable to save the pending STK request.');
    }

    return res.json({
      ok: true,
      message: 'Payment prompt sent. Check your phone and enter your M-Pesa PIN.',
      checkout_request_id: result.CheckoutRequestID
    });

  } catch (error) {
    console.error('STK Push error:', error.message);

    return res.status(500).json({
      ok: false,
      message: error.message || 'Unable to initiate payment.'
    });
  }
});
async function verifyStkPaymentWithSafaricom(checkoutId) {
  const shortcode = process.env.DARAJA_STK_SHORTCODE;
  const passkey = process.env.DARAJA_PASSKEY;

  if (!shortcode || !passkey) {
    throw new Error('STK verification credentials are missing.');
  }

  const token = await getDarajaToken();
  const timestamp = getStkTimestamp();

  const password = Buffer
    .from(`${shortcode}${passkey}${timestamp}`)
    .toString('base64');

  const response = await fetch(
    `${darajaBaseUrl}/mpesa/stkpushquery/v1/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: checkoutId
      })
    }
  );

  console.log('FIMAZ ACTUAL QUERY URL:', response.url);
console.log('FIMAZ ACTUAL QUERY STATUS:', response.status);

const data = await response.json();

console.log('FIMAZ ACTUAL QUERY BODY:', data);

if (!response.ok) {
  throw new Error(
    data.errorMessage ||
    data.error ||
    data.error_description ||
    `Safaricom query failed with HTTP ${response.status}`
  );
}

return data;
}
// 2. RECEIVE SAFARICOM PAYMENT CALLBACK

app.post('/api/payments/stk-callback', async (req, res) => {

  console.log('FIMAZ STK CALLBACK RECEIVED:', {
    checkoutRequestId:
      req.body?.Body?.stkCallback?.CheckoutRequestID,
    resultCode:
      req.body?.Body?.stkCallback?.ResultCode,
    resultDescription:
      req.body?.Body?.stkCallback?.ResultDesc
  });

  try {
    const callback = req.body?.Body?.stkCallback;

    if (!callback?.CheckoutRequestID) {
      return res.status(400).json({
        ResultCode: 1,
        ResultDesc: 'Invalid callback.'
      });
    }

    const checkoutId = callback.CheckoutRequestID;

    const { data: pending, error: lookupError } = await supabase
      .from('stk_push_requests')
      .select('phone, amount, status')
      .eq('checkout_request_id', checkoutId)
      .maybeSingle();

    if (lookupError) throw lookupError;

    if (!pending || pending.status !== 'pending') {
      return res.json({
        ResultCode: 0,
        ResultDesc: 'Already received or processed'
      });
    }

    // Safaricom reports an unsuccessful or cancelled payment.
    if (Number(callback.ResultCode) !== 0) {
      await supabase
        .from('stk_push_requests')
        .update({ status: 'failed' })
        .eq('checkout_request_id', checkoutId)
        .eq('status', 'pending');

      return res.json({
        ResultCode: 0,
        ResultDesc: 'Payment failure recorded'
      });
    }

    // Independently verify successful payment with Safaricom.
    console.log('FIMAZ: Starting Safaricom payment verification:', checkoutId);

const verification =
  await verifyStkPaymentWithSafaricom(checkoutId);

console.log('FIMAZ: Safaricom verification response:', verification);

    if (String(verification.ResultCode) !== '0') {
      console.error('Payment not verified:', checkoutId);

      await supabase
        .from('stk_push_requests')
        .update({ status: 'failed' })
        .eq('checkout_request_id', checkoutId)
        .eq('status', 'pending');

      return res.json({
        ResultCode: 0,
        ResultDesc: 'Payment not verified'
      });
    }

    // Check the verified amount against the original request.
    const callbackItems =
      callback.CallbackMetadata?.Item || [];

    const callbackAmount = callbackItems.find(
      item => item.Name === 'Amount'
    )?.Value;
console.log('FIMAZ CALLBACK AMOUNT:', callbackAmount);
console.log('FIMAZ REQUESTED AMOUNT:', pending.amount);
console.log('FIMAZ CALLBACK METADATA:', callbackItems);
    if (
      callbackAmount === undefined ||
      Number(callbackAmount) !== Number(pending.amount)
    ) {
      console.error('Payment amount mismatch:', checkoutId);

      return res.json({
        ResultCode: 0,
        ResultDesc: 'Payment amount mismatch'
      });
    }

    // Claim the request to prevent duplicate SMS.
    console.log('FIMAZ: Attempting to claim STK request:', checkoutId);

const { data: claimed, error: claimError } = await supabase
  .from('stk_push_requests')
  .update({ status: 'processing' })
  .eq('checkout_request_id', checkoutId)
  .eq('status', 'pending')
  .select('phone')
  .maybeSingle();

console.log('FIMAZ: Claim update result:', {
  claimed: Boolean(claimed),
  phone: claimed?.phone,
  error: claimError?.message
});

if (claimError) throw claimError;

if (!claimed) {
  console.log('FIMAZ: No pending STK request was claimed:', checkoutId);
  return res.json({
    ResultCode: 0,
    ResultDesc: 'Already processed'
  });
}

    if (!africasTalking) {
      await supabase
        .from('stk_push_requests')
        .update({ status: 'sms_failed' })
        .eq('checkout_request_id', checkoutId);

      return res.json({
        ResultCode: 0,
        ResultDesc: 'SMS service unavailable'
      });
    }

    const smsMessage =
      'Thank you for your payment! FIMAZ KINYOZI appreciates your business. Karibu tena!';

    try {
      const smsResult = await africasTalking.SMS.send({
  to: ['+' + claimed.phone],
  message: smsMessage
});

console.log('FIMAZ: Africa Talking SMS response:', JSON.stringify(smsResult));

const recipient =
  smsResult?.SMSMessageData?.Recipients?.[0];

console.log('FIMAZ: SMS recipient result:', recipient);

const sent =
  recipient?.statusCode === 101 ||
  recipient?.status === 'Success';

console.log('FIMAZ: SMS delivery decision:', {
  phone: claimed.phone,
  statusCode: recipient?.statusCode,
  recipientStatus: recipient?.status,
  sent
});

const { error: smsUpdateError } = await supabase
  .from('stk_push_requests')
  .update({
    status: sent ? 'sms_sent' : 'sms_failed'
  })
  .eq('checkout_request_id', checkoutId);

if (smsUpdateError) {
  console.error('FIMAZ: SMS status update error:', smsUpdateError.message);
  throw smsUpdateError;
}


    } catch (smsError) {
      console.error('Thank-you SMS error:', smsError.message);

      await supabase
        .from('stk_push_requests')
        .update({ status: 'sms_failed' })
        .eq('checkout_request_id', checkoutId);
    }

    return res.json({
      ResultCode: 0,
      ResultDesc: 'Accepted'
    });

  } catch (error) {
    console.error('STK callback error:', error.message);

    return res.status(500).json({
      ResultCode: 1,
      ResultDesc: 'Callback verification failed'
    });
  }
});

// 3. CHECK PAYMENT REQUEST STATUS
app.get('/api/payments/stk-status/:checkoutId', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('stk_push_requests')
      .select('status, amount')
      .eq('checkout_request_id', req.params.checkoutId)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        ok: false,
        message: 'Payment request not found.'
      });
    }

    return res.json({
      ok: true,
      status: data.status,
      amount: data.amount
    });

  } catch (error) {
    console.error('STK status error:', error.message);

    return res.status(500).json({
      ok: false,
      message: 'Unable to check payment status.'
    });
  }
});
app.listen(PORT, '0.0.0.0', () => {
  console.log(`FIMAZ server running on port ${PORT}`);
});