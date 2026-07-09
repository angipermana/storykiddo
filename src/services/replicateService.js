const Replicate = require("replicate");
const { supabaseAdmin } = require("./supabaseService");
const fs = require('fs');
const path = require('path');

const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN,
});

exports.startFaceSwap = async (photoUrl, orderId, pageNumber) => {
  try {
    const webhookUrl = `${process.env.APP_URL}/webhooks/replicate`;
    
    // Read the astronaut image and convert to base64 data URI to avoid ngrok block
    const imagePath = path.join(__dirname, '../public/images/astronaut.jpg');
    const imageBase64 = fs.readFileSync(imagePath, 'base64');
    const destinationImageURI = `data:image/jpeg;base64,${imageBase64}`;

    const prediction = await replicate.predictions.create({
      version: "518f2116425c40acb5c234031c55daf843c1357eff784370fe9489e57b65c150",
      input: {
        execution_type: "face_swap",
        source_face_image: photoUrl,
        destination_image: destinationImageURI,
        source_face_index: 0,
        destination_face_index: 0
      },
      webhook: webhookUrl,
      webhook_events_filter: ["completed"]
    });

    const predictionId = prediction.id;

    // Save to processing_logs
    const { error } = await supabaseAdmin
      .from('processing_logs')
      .insert([
        {
          order_id: orderId,
          page_number: pageNumber,
          replicate_prediction_id: predictionId,
          status: 'pending'
        }
      ]);

    if (error) {
      console.error('Error saving processing_log:', error);
      throw error;
    }

    console.log(`✅ Prediction created: ${predictionId} for order ${orderId} page ${pageNumber}`);
    return predictionId;

  } catch (error) {
    console.error('Error starting face swap:', error);
    throw error;
  }
};