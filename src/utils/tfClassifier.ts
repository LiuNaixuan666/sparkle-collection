import * as tf from '@tensorflow/tfjs';
import * as mobilenet from '@tensorflow-models/mobilenet';

let model: mobilenet.MobileNet | null = null;
let modelLoading = false;

export async function loadModel(): Promise<mobilenet.MobileNet> {
  if (model) return model;
  if (modelLoading) {
    while (modelLoading) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return model!;
  }

  modelLoading = true;
  try {
    await tf.ready();
    model = await mobilenet.load();
    return model;
  } finally {
    modelLoading = false;
  }
}

export async function classifyImage(
  imageData: string
): Promise<Array<{ className: string; probability: number }>> {
  const model = await loadModel();

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      try {
        const predictions = await model.classify(img);
        resolve(
          predictions.map((p) => ({
            className: p.className,
            probability: p.probability,
          }))
        );
      } catch (error) {
        reject(error);
      }
    };
    img.onerror = () => reject(new Error('Failed to load image for classification'));
    img.src = imageData;
  });
}
