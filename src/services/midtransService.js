const midtransClient = require('midtrans-client');

const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';

// Inisialisasi Snap
const snap = new midtransClient.Snap({
  isProduction: isProduction,
  serverKey: process.env.MIDTRANS_SERVER_KEY,
  clientKey: process.env.MIDTRANS_CLIENT_KEY
});

/**
 * Buat transaksi Midtrans Snap
 * @param {Object} order - Data order dari database
 * @param {Object} user - Data user dari database
 * @param {String} themeName - Nama tema
 * @returns {String} snapToken
 */
exports.createTransaction = async (order, user, themeName) => {
  const parameter = {
    transaction_details: {
      order_id: order.id,
      gross_amount: 35000
    },
    customer_details: {
      first_name: user.full_name || 'Pelanggan'
    },
    item_details: [{
      id: order.theme_id || 'TEMA_PREMIUM',
      price: 35000,
      quantity: 1,
      name: `Buku Cerita - ${themeName}`
    }]
  };

  try {
    const transaction = await snap.createTransaction(parameter);
    return transaction.token;
  } catch (error) {
    console.error('Error creating midtrans transaction:', error);
    throw error;
  }
};
