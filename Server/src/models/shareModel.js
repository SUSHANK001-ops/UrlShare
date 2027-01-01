const { DataTypes, UUIDV4 } = require('sequelize');
const { sequelize } = require('../config/db.js');

// A Share groups one or more files under a single shortCode
const Share = sequelize.define('Share', {
    id: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue: UUIDV4
    },
    shortCode: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: false
    },
    expiresAt: {
        type: DataTypes.DATE,
        allowNull: true
    },
    downloadCount: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    totalSize: {
        type: DataTypes.BIGINT,
        defaultValue: 0
    },
    fileCount: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    passwordHash: {
        type: DataTypes.STRING,
        allowNull: true
    }
}, {
    timestamps: true
});

// Each file belongs to a Share and maps 1:1 to an object in Cloudflare R2
const ShareFile = sequelize.define('ShareFile', {
    id: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue: UUIDV4
    },
    shareId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
            model: Share,
            key: 'id'
        }
    },
    originalName: {
        type: DataTypes.STRING,
        allowNull: false
    },
    r2Key: {
        type: DataTypes.STRING(1024),
        allowNull: false,
        // Existing rows from the Cloudinary era get '' on migration; the
        // cleanup service treats them as already-gone objects.
        defaultValue: ''
    },
    mimeType: {
        type: DataTypes.STRING,
        defaultValue: 'application/octet-stream'
    },
    fileSize: {
        type: DataTypes.BIGINT,
        defaultValue: 0
    }
}, {
    timestamps: true
});

// Associations
Share.hasMany(ShareFile, { foreignKey: 'shareId', as: 'files', onDelete: 'CASCADE' });
ShareFile.belongsTo(Share, { foreignKey: 'shareId', as: 'share' });

module.exports = { Share, ShareFile };
