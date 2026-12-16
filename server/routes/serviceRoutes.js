const express = require('express');
const {
  createService,
  getServices,
  getServiceById,
  updateService,
  deleteService,
} = require('../controllers/serviceController');

const router = express.Router();

router.route('/').post(createService).get(getServices);
router
  .route('/:id')
  .get(getServiceById)
  .patch(updateService)
  .delete(deleteService);

module.exports = router;
